import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { effects, studies, explain, type Hit, type Result } from "../api/evidence";
import { compounds, type Compound } from "../api/compounds";
import { kinds } from "../api/sources";
import { StudyCard } from "./CompoundEvidencePanel";
function Hits({ items }: { items: Hit[] }) {
  const { t, i18n } = useTranslation();
  return items.map((hit) => (
    <article key={hit.strain_id}>
      <Link to={"/strains/" + hit.strain_id}>{hit.name}</Link>
      <details className="reason">
        <summary>{t("research.why")}</summary>
        {hit.reasons.map((r, i) => (
          <div key={i}>
            <Link to={"/library/" + r.source_id}>
              {r.source_title} · v{r.source_version}
            </Link>{" "}
            · {t("refs." + r.source_kind)} · {t("profiles." + r.scope)} {r.sample_ref}
            {r.statement ? (
              <>
                <p>{r.statement}</p>
                <small>
                  {t("research." + r.polarity)} · v{r.assertion_version} {r.locator}
                </small>
              </>
            ) : (
              <>
                <p>
                  <Link to={"/terpenes/" + r.compound_id}>
                    {i18n.language.startsWith("en") ? r.name_en : r.name_de}
                  </Link>{" "}
                  · {t("profiles." + r.result_state)} · {t("profiles.title")} v{r.profile_version}
                </p>
                {r.evidence.map((item) => (
                  <StudyCard key={item.id} item={item} />
                ))}
                <p>{t("research.gap")}</p>
              </>
            )}
          </div>
        ))}
      </details>
    </article>
  ));
}
export default function ResearchSearch() {
  const { t, i18n } = useTranslation();
  const [result, setResult] = useState<Result>();
  const [terms, setTerms] = useState<Compound[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [params, setParams] = useState<URLSearchParams>();
  const [negative, setNegative] = useState(false);
  const [pre, setPre] = useState(false);
  async function run(p: URLSearchParams, skip = 0) {
    setBusy(true);
    setError(false);
    setResult(undefined);
    p.set("skip", String(skip));
    setParams(p);
    try {
      const data = await explain(p);
      setNegative(data.negated);
      setResult(data);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="research form-card">
      <summary>{t("research.title")}</summary>
      <p>{t("research.hint")}</p>
      <form
        onChange={() => setResult(undefined)}
        onSubmit={(e) => {
          e.preventDefault();
          const p = new URLSearchParams();
          new FormData(e.currentTarget).forEach((v, k) => {
            if (v) p.append(k, String(v));
          });
          run(p);
        }}
      >
        <fieldset disabled={busy}>
          <label>
            {t("research.question")}
            <input
              className="input"
              name="q"
              required
              maxLength={250}
              pattern=".*\S.*"
              placeholder={t("research.example")}
              onChange={(e) => {
                setNegative(false);
                const topic = e.currentTarget.form?.elements.namedItem("effect");
                if (topic instanceof HTMLSelectElement) topic.value = "";
              }}
            />
          </label>
          <div className="research-fields">
            <label>
              {t("research.effect")}
              <select className="input" name="effect">
                <option value="">{t("research.auto")}</option>
                {effects.map((k) => (
                  <option key={k} value={k}>
                    {t("research." + k)}
                  </option>
                ))}
              </select>
            </label>
            {negative && (
              <label>
                {t("research.negative")}
                <select className="input" name="negation" required>
                  <option value="">—</option>
                  {["denied", "exclude"].map((k) => (
                    <option key={k} value={k}>
                      {t("research." + k)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <label>
            <input
              type="checkbox"
              name="include_preclinical"
              value="true"
              checked={pre}
              onChange={(e) => setPre(e.target.checked)}
            />{" "}
            {t("research.pre")}
          </label>
          <details
            onToggle={(e) => {
              if (e.currentTarget.open && !terms.length)
                compounds
                  .list("", "", "", "")
                  .then((p) => setTerms(p.items))
                  .catch(() => setError(true));
            }}
          >
            <summary>{t("research.filters")}</summary>
            <div className="research-fields">
              {Object.entries({
                source_kind: kinds,
                study_type: studies.filter(
                  (k) => k !== "unclear" && (pre || !["animal", "in_vitro"].includes(k)),
                ),
                compound_match: ["any", "all"],
              }).map(([name, list]) => (
                <label key={name}>
                  {t("research." + name)}
                  <select name={name} className="input">
                    {name !== "compound_match" && <option value="">—</option>}
                    {list.map((k) => (
                      <option key={k} value={k}>
                        {t(
                          (name === "source_kind"
                            ? "refs."
                            : name === "compound_match"
                              ? "profiles."
                              : "research.") + k,
                        )}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div className="research-fields">
              {terms.map((c) => (
                <label key={c.id}>
                  <input name="compound_ids" type="checkbox" value={c.id} />{" "}
                  {i18n.language.startsWith("en") ? c.name_en : c.name_de}
                </label>
              ))}
            </div>
          </details>
          <button type="submit" className="btn btn-primary">
            {t("research.search")}
          </button>
        </fieldset>
      </form>
      {error && <p role="alert">{t("refs.error")}</p>}
      {result && (
        <div aria-live="polite">
          {result.needs_clarification ? (
            <p>
              {t(result.negated ? "research.negative" : "research.clarify")}{" "}
              {result.candidates.map((k) => t("research." + k)).join(" · ")}
            </p>
          ) : (
            <>
              <p>
                {t("research.interpreted")} <strong>{t("research." + result.effect)}</strong>
              </p>
              {result.insufficient_data ? (
                <p>{t("research.missing")}</p>
              ) : (
                <>
                  <section className="direct-hits">
                    <h3>
                      {t("research.direct")} ({result.total_documented})
                    </h3>
                    <Hits items={result.documented_claim_matches} />
                  </section>
                  {!result.negated && (
                    <section className="exploratory-hits">
                      <h3>
                        {t("research.indirect")} ({result.total_exploratory})
                      </h3>
                      <p>{t("research.gap")}</p>
                      <Hits items={result.exploratory_compound_matches} />
                    </section>
                  )}
                  {params &&
                    [-1, 1].map((n) => {
                      const skip = result.skip + n * result.limit;
                      return (
                        skip >= 0 &&
                        skip < Math.max(result.total_documented, result.total_exploratory) && (
                          <button
                            key={n}
                            className="btn btn-secondary"
                            onClick={() => run(new URLSearchParams(params), skip)}
                          >
                            {t(n === 1 ? "refs.next" : "refs.prev")}
                          </button>
                        )
                      );
                    })}
                </>
              )}
            </>
          )}
        </div>
      )}
    </details>
  );
}
