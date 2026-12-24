import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { references, type Statement } from "../api/sources";

export default function StrainSources({ id }: { id: string }) {
  const { t } = useTranslation();
  const [all, setAll] = useState<Statement[]>([]);
  const [rows, setRows] = useState<Statement[]>([]);
  const [key, setKey] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([references.statements(), references.linked(id)])
      .then(([items, links]) => {
        if (active) {
          setAll(items);
          setRows(links);
        }
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [id]);
  async function change(remove?: string) {
    setBusy(true);
    try {
      if (remove) await references.unlink(id, remove);
      else await references.link(id, key);
      setRows(await references.linked(id));
      setKey("");
      setError(false);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  const available = all.filter((a) => !rows.some((v) => v.id === a.id));
  return (
    <section className="form-card references source-links">
      <h2>{t("refs.links")}</h2>
      <Link to="/library">{t("refs.manage")} →</Link>
      {error && <p role="alert">{t("refs.error")}</p>}
      {available.length > 0 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            change();
          }}
        >
          <label>
            {t("refs.choose")}
            <select className="select" value={key} required onChange={(e) => setKey(e.target.value)}>
              <option value="">—</option>
              {available.map((a) => (
                <option value={a.id} key={a.id}>
                  {a.source_title} · v{a.source_version} — {a.raw_statement}
                </option>
              ))}
            </select>
          </label>
          <button className="btn btn-primary" type="submit" disabled={!key || busy}>
            {t("refs.link")}
          </button>
        </form>
      )}
      {rows.map((a) => (
        <article key={a.id} className="citation">
          <Link to={"/library/" + a.source_id}>
            {a.source_title} · v{a.source_version}
          </Link>
          <p>{a.raw_statement}</p>
          <small>
            {t("refs.unreviewed")} {a.locator && " · " + a.locator}
          </small>
          <button
            className="btn btn-secondary btn-sm unlink-source"
            disabled={busy}
            onClick={() => change(a.id)}
          >
            {t("refs.unlink")}
          </button>
        </article>
      ))}
    </section>
  );
}
