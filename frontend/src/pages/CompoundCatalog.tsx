import CompoundEvidencePanel from "../components/CompoundEvidencePanel";
import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowUpRight, ChevronRight, FlaskConical } from "lucide-react";
import {
  classes,
  compounds,
  identities,
  type Citation,
  type Compound,
  type CompoundDetail,
  type Review,
} from "../api/compounds";
import { useAuth } from "../context/AuthContext";
import SearchBar from "../components/SearchBar";
import { useSearch } from "../hooks/useSearch";

function Reference({ value }: { value: Citation }) {
  const { t } = useTranslation();
  return (
    <div className="compound-reference">
      <a href={value.url} target="_blank" rel="noopener noreferrer">
        {value.title} <ArrowUpRight size={14} />
      </a>
      {value.id && (
        <Link to={"/library/" + value.id}>
          {t("catalog.source")} · v{value.version}
        </Link>
      )}
    </div>
  );
}

function Details({ row }: { row: CompoundDetail }) {
  const { t } = useTranslation();
  return (
    <div className="compound-info">
      <section>
        <h3>{t("catalog.identity")}</h3>
        <p>
          {row.name_de} (DE) · {row.name_en} (EN)
        </p>
        <p>
          {t("catalog." + row.chemical_class)}
          {row.subclass && " · " + t("catalog." + row.subclass)}
        </p>
        <p>{t("catalog." + row.specificity)}</p>
        {row.aliases.length > 0 && (
          <p>
            {t("catalog.aliases")} ·{" "}
            {row.aliases
              .map(
                (a) =>
                  a.name +
                  (a.language === "und" ? "" : " (" + a.language.toUpperCase() + ")") +
                  (a.conflict ? " ⚠" : ""),
              )
              .join(", ")}
          </p>
        )}
        <small>
          {[
            row.cas && "CAS " + row.cas,
            row.pubchem_cid && "PubChem " + row.pubchem_cid,
            row.inchikey && "InChIKey " + row.inchikey,
          ]
            .filter(Boolean)
            .join(" · ") || t("catalog.noIds")}
        </small>
        {(row.parent_compound_id || row.entry === "generic") && <p>{t("catalog.genericNote")}</p>}
      </section>
      <section>
        <h3>{t("catalog.aroma")}</h3>
        {row.aroma ? (
          <>
            <p>{t("catalog." + row.aroma.term)}</p>
            {row.aroma.scope !== "compound" && <small>{t("catalog.scope_" + row.aroma.scope)}</small>}
            <Reference value={row.aroma.reference} />
          </>
        ) : (
          <p>{t("catalog.noAroma")}</p>
        )}
      </section>
      <section>
        <h3>{t("catalog.research")}</h3>
        {row.reference.id ? (
          <CompoundEvidencePanel key={row.id} id={row.id} />
        ) : (
          <p>{t("catalog.noEffects")}</p>
        )}
      </section>
      <section>
        <h3>{t("catalog.occurrence")}</h3>
        <p>{t("catalog.scope")}</p>
        <Reference value={row.reference} />
        <small>
          {row.catalog_version} · {row.entry === "generic" ? t("catalog.generic") : row.entry}
        </small>
      </section>
    </div>
  );
}

function name(row: Compound, lang: string) {
  return lang.startsWith("de") ? row.name_de : row.name_en;
}

function CompoundPage({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const [row, setRow] = useState<CompoundDetail>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    compounds
      .detail(id)
      .then((v) => {
        if (active) setRow(v);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [id]);
  return (
    <div className="catalog">
      <Link className="catalog-back btn btn-secondary" to="/terpenes">
        <ArrowLeft size={16} /> {t("catalog.title")}
      </Link>
      {error ? (
        <p role="alert">{t("refs.error")}</p>
      ) : (
        row && (
          <article className="compound-detail form-card">
            <h1>{name(row, i18n.language)}</h1>
            <Details row={row} />
            {(row.parent_compound_id || row.entry === "generic") && (
              <Link
                className="btn btn-secondary"
                to={"/terpenes?family=" + (row.parent_compound_id || row.id)}
              >
                {t("catalog.family")}
              </Link>
            )}
          </article>
        )
      )}
    </div>
  );
}

function CatalogReview({ done }: { done: () => void }) {
  const { t, i18n } = useTranslation();
  const [review, setReview] = useState<Review>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function submit() {
    setBusy(true);
    setError(false);
    try {
      if (review) {
        await compounds.approve(review.version);
        done();
      } else setReview(await compounds.review());
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="form-card">
      <h2>{t("catalog.reviewTitle")}</h2>
      <p>{t("catalog.reviewHint")}</p>
      {review && (
        <div className="catalog-candidate">
          {review.items.map((row) => (
            <details key={row.id}>
              <summary>
                {name(row, i18n.language)} · {t("catalog." + row.specificity)}
              </summary>
              <Details row={row} />
            </details>
          ))}
        </div>
      )}
      {error && <p role="alert">{t("refs.error")}</p>}
      <button
        disabled={busy}
        className={"btn btn-primary " + (review ? "catalog-approve" : "catalog-review")}
        onClick={submit}
      >
        {review ? t("catalog.approve", { version: review.version }) : t("catalog.review")}
      </button>
    </section>
  );
}

function CatalogList() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { search, input } = useSearch();
  const [params, setParams] = useSearchParams();
  const family = params.get("family") || "";
  const [kind, setKind] = useState("");
  const [identity, setIdentity] = useState("");
  const [rows, setRows] = useState<Compound[]>();
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    compounds
      .list(search, kind, identity, family)
      .then((page) => {
        if (active) {
          setRows(page.items);
          setError(false);
        }
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [search, kind, identity, family, revision]);
  const filtered = !!(search || kind || identity || family);
  return (
    <div className="catalog search-page">
      <div className="page-header">
        <h1>{t("catalog.title")}</h1>
      </div>
      <SearchBar {...input} placeholder={t("catalog.search")} loading={loading} />
      <div className="catalog-filters">
        <label>
          {t("catalog.class")}
          <select className="select" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">{t("catalog.all")}</option>
            {classes.map((k) => (
              <option key={k} value={k}>
                {t("catalog." + k)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("catalog.identity")}
          <select className="select" value={identity} onChange={(e) => setIdentity(e.target.value)}>
            <option value="">{t("catalog.all")}</option>
            {identities.map((k) => (
              <option key={k} value={k}>
                {t("catalog." + k)}
              </option>
            ))}
          </select>
        </label>
        {filtered && (
          <button
            className="btn btn-secondary"
            onClick={() => {
              input.onChange("");
              setKind("");
              setIdentity("");
              setParams({});
            }}
          >
            {t("catalog.reset")}
          </button>
        )}
      </div>
      {family && <p>{t("catalog.familyActive")}</p>}
      {error ? (
        <p role="alert">{t("refs.error")}</p>
      ) : (
        rows &&
        (rows.length ? (
          <>
            <p aria-live="polite">
              {t("catalog.count", { total: rows.length })} · {rows[0].catalog_version}
            </p>
            <div className="compound-grid">
              {rows.map((row) => (
                <Link key={row.id} className="compound-tile" to={"/terpenes/" + row.id}>
                  <div>
                    <FlaskConical size={17} /> {t("catalog." + row.chemical_class)}
                    <ChevronRight size={17} />
                  </div>
                  <strong>{name(row, i18n.language)}</strong>
                  <small>{t("catalog." + row.specificity)}</small>
                </Link>
              ))}
            </div>
          </>
        ) : filtered ? (
          <p>{t("catalog.empty")}</p>
        ) : user?.is_superuser ? (
          <CatalogReview done={() => setRevision((v) => v + 1)} />
        ) : (
          <p>{t("catalog.pending")}</p>
        ))
      )}
    </div>
  );
}

export default function CompoundCatalog() {
  const { id } = useParams();
  return id ? <CompoundPage key={id} id={id} /> : <CatalogList />;
}
