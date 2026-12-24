import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { options, provenance, type Origin, type Parent } from "../api/provenance";
import type { Strain } from "../types";

const blank = (): Parent => ({ strain_id: null, external: null, role: null });
export default function Provenance({ strain }: { strain: Strain }) {
  const { t, i18n } = useTranslation();
  const [data, setData] = useState<Awaited<ReturnType<typeof options>>>();
  const [rows, setRows] = useState<Origin[]>([]);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [key, setKey] = useState("");
  const [parents, setParents] = useState([blank()]);
  const [hypothesis, setHypothesis] = useState("A");
  const statement = data?.statements.find((a) => a.id === key);
  const service = provenance(strain.id);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      setError(
        t(
          msg === "Provenance cycle"
            ? "origin.cycle"
            : msg === "Version conflict"
              ? "refs.conflict"
              : "origin.error",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  async function load(skip: number) {
    const page = await service.list(skip);
    setRows((old) => (skip ? [...old, ...page] : page));
    setMore(page.length === 50);
  }
  function change(i: number, patch: Partial<Parent>) {
    setParents((old) => old.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  }
  function label(id: string) {
    return (data?.strains.find((s) => s.id === id)?.name ?? "") + " · " + id.slice(0, 8);
  }
  function preview(slots: Parent[]) {
    return (
      <ol>
        {slots.map((p, i) => (
          <li key={i}>
            {p.strain_id ? (
              <Link to={"/strains/" + p.strain_id}>{label(p.strain_id)}</Link>
            ) : p.external ? (
              p.external + " (" + t("origin.external") + ")"
            ) : (
              t("origin.unknown")
            )}
            {p.role && " · " + p.role} → {strain.name}
          </li>
        ))}
      </ol>
    );
  }
  const date = (v: string) =>
    new Date(/(Z|[+-]\d\d:\d\d)$/.test(v) ? v : v + "Z").toLocaleString(i18n.language);
  return (
    <details
      className="origin form-card"
      onToggle={(e) => {
        if (e.currentTarget.open && !busy && !editing)
          run(async () => {
            setData(await options());
            await load(0);
          });
      }}
    >
      <summary>{t("origin.title")}</summary>
      <p>{t("origin.note")}</p>
      <Link className="btn btn-secondary graph-link" to={"/lineage/" + strain.id}>{t("graph.title")}</Link>
      {strain.genetic_origin && (
        <p>
          <b>{t("strains.genetic_origin")}</b> {strain.genetic_origin}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          <button className="btn btn-secondary" disabled={busy} onClick={() => setEditing(!editing)}>
            {t(editing ? "refs.cancel" : "origin.add")}
          </button>
          {editing && (
            <form
              className="origin-create"
              onSubmit={(e) => {
                e.preventDefault();
                if (!statement) return;
                const form = new FormData(e.currentTarget);
                run(async () => {
                  const row = await service.create({
                    assertion_id: statement.id,
                    assertion_version: statement.version,
                    hypothesis,
                    parents,
                    period: String(form.get("period")).trim() || null,
                    comment: String(form.get("comment")).trim() || null,
                  });
                  setRows((old) => [row, ...old]);
                  setEditing(false);
                  setParents([blank()]);
                  setKey("");
                });
              }}
            >
              <fieldset disabled={busy}>
                <label>
                  {t("origin.original")}
                  <select
                    required
                    className="input"
                    name="assertion"
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                  >
                    <option value="">—</option>
                    {data.statements.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.source_title} · {a.raw_statement.slice(0, 100)} · {a.id.slice(0, 8)}
                      </option>
                    ))}
                  </select>
                </label>
                <Link to="/library">{t("origin.library")}</Link>
                {statement && (
                  <blockquote>
                    {statement.raw_statement} · {statement.locator}
                  </blockquote>
                )}
                <label>
                  {t("origin.hypothesis")}
                  <input
                    className="input"
                    name="hypothesis"
                    required
                    maxLength={300}
                    value={hypothesis}
                    onChange={(e) => setHypothesis(e.target.value)}
                  />
                </label>
                <small>{t("origin.group")}</small>
                {parents.map((p, i) => (
                  <div className="origin-slot" key={i}>
                    <label>
                      {t("origin.ref")} {i + 1}
                      <select
                        name="parent"
                        className="input"
                        value={p.strain_id ?? (p.external !== null ? "external" : "")}
                        onChange={(e) => {
                          const val = e.target.value;
                          change(i, {
                            strain_id: val === "external" ? null : val || null,
                            external: val === "external" ? "" : null,
                          });
                        }}
                      >
                        <option value="">{t("origin.unknown")}</option>
                        <option value="external">{t("origin.external")}</option>
                        {data.strains
                          .filter((s) => s.id !== strain.id)
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} · {s.id.slice(0, 8)}
                            </option>
                          ))}
                      </select>
                    </label>
                    {p.external !== null && (
                      <label>
                        {t("origin.external")}
                        <input
                          name="external"
                          className="input"
                          required
                          maxLength={300}
                          value={p.external}
                          onChange={(e) => change(i, { external: e.target.value })}
                        />
                      </label>
                    )}
                    <label>
                      {t("origin.role")}
                      <input
                        className="input"
                        maxLength={300}
                        value={p.role ?? ""}
                        onChange={(e) => change(i, { role: e.target.value || null })}
                      />
                    </label>
                    {parents.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setParents(parents.filter((_, j) => i !== j))}
                      >
                        {t("origin.remove")}
                      </button>
                    )}
                  </div>
                ))}
                {parents.length < 32 && (
                  <button
                    className="btn btn-secondary"
                    type="button"
                    onClick={() => setParents([...parents, blank()])}
                  >
                    {t("origin.another")}
                  </button>
                )}
                <label>
                  {t("origin.period")}
                  <input className="input" name="period" maxLength={300} />
                </label>
                <label>
                  {t("origin.comment")}
                  <textarea className="textarea" name="comment" maxLength={12000} />
                </label>
                <strong>
                  {t("origin.preview")} · {hypothesis}
                </strong>
                {preview(parents)}
                <button className="btn btn-primary" type="submit">
                  {t("refs.save")}
                </button>
              </fieldset>
            </form>
          )}
          {!rows.length && !busy && <p>{t("origin.empty")}</p>}
          {rows.map((o) => {
            const a = o.statement,
              last = o.reviews.at(-1);
            return (
              <article key={o.id}>
                <h3>
                  {t("origin.hypothesis")} {o.hypothesis} · {t("origin." + (last?.decision ?? "unreviewed"))}
                </h3>
                <small>
                  {date(o.created_at)} · {o.period}
                </small>
                {preview(o.parents)}
                <blockquote>{a.raw_statement}</blockquote>
                <Link to={"/library/" + a.source_id}>
                  {t("refs." + o.source_kind)} · {a.source_title} · v{a.source_version}
                </Link>{" "}
                · {t("refs.statement")} v{a.version} {a.locator}
                {o.source_withdrawn && <strong> · {t("research.withdrawn")}</strong>}
                {o.comment && <p>{o.comment}</p>}
                {o.reviews.map((r) => (
                  <p key={r.expected_version}>
                    <b>{t("origin." + r.decision)}</b> · {date(r.created_at)} · {r.scope} · {r.reason}
                  </p>
                ))}
                {last?.decision !== "withdrawn" && (
                  <details>
                    <summary>{t("origin.review")}</summary>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const form = e.currentTarget,
                          fields = new FormData(form);
                        run(async () => {
                          const updated = await service.review(o.id, {
                            expected_version: o.reviews.length + 1,
                            decision: String(fields.get("decision")),
                            scope: String(fields.get("scope")),
                            reason: String(fields.get("reason")),
                          });
                          setRows((old) => old.map((row) => (row.id === o.id ? updated : row)));
                          form.reset();
                          form.closest("details")?.removeAttribute("open");
                        });
                      }}
                    >
                      <fieldset disabled={busy}>
                        <label>
                          {t("origin.decision")}
                          <select name="decision" className="input" required>
                            <option value="">—</option>
                            {["reviewed", "disputed", "withdrawn"].map((k) => (
                              <option key={k} value={k}>
                                {t("origin." + k)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          {t("origin.scope")}
                          <input name="scope" required className="input" maxLength={300} />
                        </label>
                        <label>
                          {t("origin.reason")}
                          <textarea name="reason" required className="textarea" maxLength={12000} />
                        </label>
                        <button className="btn btn-primary" type="submit">
                          {t("refs.save")}
                        </button>
                      </fieldset>
                    </form>
                  </details>
                )}
              </article>
            );
          })}
          {more && (
            <button
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => run(() => load(rows.length))}
            >
              {t("refs.next")}
            </button>
          )}
        </>
      )}
    </details>
  );
}
