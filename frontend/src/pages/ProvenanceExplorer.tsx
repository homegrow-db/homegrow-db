import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { GitFork, Network, List } from "lucide-react";
import { getStrains } from "../api/strains";
import { references, type Statement } from "../api/sources";
import {
  graphPage,
  originDetail,
  provenance,
  type GraphEdge,
  type GraphPage,
  type Origin,
} from "../api/provenance";
import ProvenanceGraph from "../components/ProvenanceGraph";
import type { Strain } from "../types";

function Picker() {
  const { t } = useTranslation();
  const [q, setQ] = useState("");
  const [skip, setSkip] = useState(0);
  const [results, setResults] = useState<Strain[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(
      () =>
        getStrains(skip, 12, q)
          .then((p) => {
            if (active) {
              setResults(p.items);
              setTotal(p.total);
              setError(false);
            }
          })
          .catch(() => {
            if (active) setError(true);
          }),
      150,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q, skip]);
  return (
    <div className="form-card">
      <label>
        {t("graph.pick")}
        <input
          type="search"
          className="input"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setSkip(0);
          }}
        />
      </label>
      {error && <p role="alert">{t("refs.error")}</p>}
      <div className="lineage-roots">
        {results.map((s) => (
          <Link className="lineage-root" key={s.id} to={"/lineage/" + s.id}>
            <strong>{s.name}</strong>
            <small>
              {s.breeder} · {s.id.slice(0, 8)}
            </small>
          </Link>
        ))}
      </div>
      {skip > 0 && (
        <button className="btn btn-secondary" onClick={() => setSkip(skip - 12)}>
          {t("refs.prev")}
        </button>
      )}
      {skip + 12 < total && (
        <button className="btn btn-secondary" onClick={() => setSkip(skip + 12)}>
          {t("refs.next")}
        </button>
      )}
      {!total && !error && <p>{t("refs.empty")}</p>}
    </div>
  );
}
function Evidence({ edge }: { edge: GraphEdge }) {
  const { t, i18n } = useTranslation();
  const [entry, setEntry] = useState<Origin>();
  const [versions, setVersions] = useState<Statement[]>([]);
  const [others, setOthers] = useState<Origin[]>([]);
  const [error, setError] = useState(false);
  const [more, setMore] = useState(false);
  const load = useCallback(
    async (skip: number) => {
      const rows = await provenance(edge.child).list(skip);
      setOthers((old) => (skip ? [...old, ...rows] : rows));
      setMore(rows.length === 50);
    },
    [edge.child],
  );
  useEffect(() => {
    originDetail(edge)
      .then(async (row) => {
        setEntry(row);
        setVersions(await references.versions(row.assertion_id));
        await load(0);
      })
      .catch(() => setError(true));
  }, [edge, load]);
  const a = entry?.statement;
  return (
    <article className="lineage-evidence">
      {error && <p role="alert">{t("refs.error")}</p>}
      {entry && a && (
        <>
          <strong>
            {t("origin.hypothesis")} {entry.hypothesis} ·{" "}
            {t("origin." + (entry.reviews.at(-1)?.decision ?? "unreviewed"))}
          </strong>
          <blockquote>{a.raw_statement}</blockquote>
          <Link to={"/library/" + a.source_id}>
            {a.source_title} · v{a.source_version}
          </Link>{" "}
          · {t("refs." + entry.source_kind)} {a.locator}
          {entry.source_withdrawn && <strong>{t("research.withdrawn")}</strong>}
          <p>
            {entry.period} {entry.comment}
          </p>
          <small>
            {t("refs.statement")} v{a.version} · {a.id}
          </small>
          <details>
            <summary>{t("refs.history")}</summary>
            {entry.reviews.map((r) => (
              <p key={r.expected_version}>
                {new Date(r.created_at + "Z").toLocaleString(i18n.language)} · {t("origin." + r.decision)} ·{" "}
                {r.scope} · {r.reason}
              </p>
            ))}
            {versions.map((v) => (
              <p key={v.version}>
                v{v.version} · {v.raw_statement} · {v.source_title} v{v.source_version}
              </p>
            ))}
          </details>
          <details>
            <summary>{t("graph.other")}</summary>
            {others
              .filter((o) => o.id !== entry.id)
              .map((o) => (
                <p key={o.id}>
                  {t("origin.hypothesis")} {o.hypothesis} ·{" "}
                  {t("origin." + (o.reviews.at(-1)?.decision ?? "unreviewed"))} · {o.statement.raw_statement}{" "}
                  ·{" "}
                  <Link to={"/library/" + o.statement.source_id}>
                    {o.statement.source_title} v{o.statement.source_version}
                  </Link>{" "}
                  {o.source_withdrawn && t("research.withdrawn")}
                </p>
              ))}
            {others.length === 1 && others[0].id === entry.id && <p>{t("refs.empty")}</p>}
            {more && (
              <button
                className="btn btn-secondary"
                onClick={() => load(others.length).catch(() => setError(true))}
              >
                {t("refs.next")}
              </button>
            )}
          </details>
        </>
      )}
    </article>
  );
}
function merge(page: GraphPage, next: GraphPage) {
  if (page.hypothesis !== next.hypothesis) return next;
  return {
    ...next,
    nodes: [...new Map([...page.nodes, ...next.nodes].map((n) => [n.id, n])).values()],
    edges: [...new Map([...page.edges, ...next.edges].map((e) => [e.id, e])).values()],
  };
}
function Neighbourhood({ root }: { root: string }) {
  const { t } = useTranslation();
  const [page, setPage] = useState<GraphPage>();
  const location = useLocation();
  const [hyp, setHyp] = useState<string>(location.state?.hypothesis ?? "");
  const [depth, setDepth] = useState(1);
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState("");
  const [source, setSource] = useState("");
  const [mode, setMode] = useState("tree");
  const [selected, setSelected] = useState<string | GraphEdge>(root);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (typeof selected !== "string") {
      panel.current?.focus({ preventScroll: true });
      panel.current?.scrollIntoView({ block: "nearest" });
    }
  }, [selected]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    setBusy(true);
    setError(false);
    setPage(undefined);
    setSelected(root);
    setStatus("");
    setKind("");
    setSource("");
    graphPage(root, hyp, depth)
      .then((p) => {
        if (active) setPage(p);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [root, hyp, depth]);
  const byId = useMemo(() => new Map(page?.nodes.map((n) => [n.id, n])), [page]);
  const visible = useMemo(() => {
    const edges =
      page?.edges.filter(
        (e) =>
          (!status || status === e.status) &&
          (!source || e.source_id === source) &&
          (!kind || byId.get(e.parent)?.kind === kind),
      ) ?? [];
    const ids = new Set([root, ...edges.flatMap((e) => [e.parent, e.child])]);
    return { edges, nodes: page?.nodes.filter((n) => ids.has(n.id)) ?? [] };
  }, [root, byId, page, status, source, kind]);
  function label(id: string) {
    const n = byId.get(id);
    return (n?.name ?? t("origin.unknown")) + " · " + id.replace("slot-", "").slice(0, 8);
  }
  function links(id: string) {
    return byId.get(id)?.kind === "strain" ? (
      <div className="lineage-links">
        <Link to={"/strains/" + id}>{label(id)}</Link>
        {id !== root && (
          <Link state={{ hypothesis: page?.hypothesis }} to={"/lineage/" + id}>
            {t("graph.focus")}
          </Link>
        )}
      </div>
    ) : (
      <span>
        {label(id)} ({t("origin." + byId.get(id)?.kind)})
      </span>
    );
  }
  const relevant =
    typeof selected === "string"
      ? visible.edges.filter((e) => e.parent === selected || e.child === selected)
      : [];
  const list = (edges: GraphEdge[]) => (
    <div className="lineage-list">
      {edges.map((e) => (
        <button className="lineage-edge" key={e.id} onClick={() => setSelected(e)}>
          <strong>
            {label(e.parent)} → {label(e.child)}
          </strong>
          <small>
            {t("origin." + e.status)} · {e.source_title} {e.role && " · " + e.role}
          </small>
        </button>
      ))}
    </div>
  );
  return (
    <>
      <Link to="/lineage">← {t("graph.pick")}</Link>
      <Link className="btn btn-secondary btn-sm" to={"/collection/" + root}>{t("collection.title")}</Link>
      {error && <p role="alert">{t("refs.error")}</p>}
      {busy && <p role="status">{t("common.loading")}</p>}
      {page && (
        <>
          <div className="lineage-top">
            <h2>
              <Link to={"/strains/" + root}>{label(root)}</Link>
            </h2>
            <div className="lineage-modes">
              {(
                [
                  ["tree", GitFork],
                  ["network", Network],
                  ["list", List],
                ] as const
              ).map(([k, Icon]) => (
                <button
                  key={k}
                  className={"btn btn-sm " + (mode === k ? "btn-primary" : "btn-secondary")}
                  aria-pressed={mode === k}
                  onClick={() => setMode(k)}
                >
                  <Icon size={16} /> {t("graph." + k)}
                </button>
              ))}
            </div>
          </div>
          <fieldset className="lineage-filters" disabled={busy} onChange={() => setSelected(root)}>
            <label>
              {t("origin.hypothesis")}
              <select
                className="input"
                name="hypothesis"
                value={page.hypothesis ?? ""}
                onChange={(e) => {
                  setHyp(e.target.value);
                  setDepth(1);
                }}
              >
                {!page.hypothesis && <option value="">—</option>}
                {page.hypotheses.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              {t("graph.depth")}
              <select className="input" value={depth} onChange={(e) => setDepth(Number(e.target.value))}>
                {[1, 2, 3, 4, 5].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              {t("graph.type")}
              <select className="input" value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="">{t("graph.all")}</option>
                {["strain", "external", "unknown"].map((k) => (
                  <option key={k} value={k}>
                    {t(k === "strain" ? "graph.strain" : "origin." + k)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("graph.status")}
              <select
                name="status"
                className="input"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">{t("graph.all")}</option>
                {["unreviewed", "reviewed", "disputed"].map((k) => (
                  <option key={k} value={k}>
                    {t("origin." + k)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("refs.reference")}
              <select className="input" value={source} onChange={(e) => setSource(e.target.value)}>
                <option value="">{t("graph.all")}</option>
                {[...new Map(page.edges.map((e) => [e.source_id, e.source_title]))].map(([id, title]) => (
                  <option key={id} value={id}>
                    {title} · {id.slice(0, 8)}
                  </option>
                ))}
              </select>
            </label>
          </fieldset>
          {!page.hypothesis ? (
            <p role="status">{t(page.hypotheses.length ? "graph.choose" : "origin.empty")}</p>
          ) : (
            <>
              <div className="lineage-top">
                <p role="status">
                  {t("graph.count", {
                    nodes: visible.nodes.length,
                    edges: visible.edges.length,
                    hidden: page.edges.length - visible.edges.length,
                  })}
                </p>
                {page.next_cursor !== null && (
                  <button
                    className="btn btn-secondary btn-sm"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setError(false);
                      try {
                        setPage(
                          merge(page, await graphPage(root, page.hypothesis!, depth, page.next_cursor!)),
                        );
                      } catch {
                        setError(true);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    {t("graph.more")}
                  </button>
                )}
                {page.boundary && depth < 5 && (
                  <button
                    className="btn btn-secondary btn-sm"
                    disabled={busy}
                    onClick={() => setDepth(depth + 1)}
                  >
                    {t("graph.expand")}
                  </button>
                )}
              </div>
              {page.truncated && (
                <p className="lineage-limit">
                  {t(page.capped ? "graph.capped" : page.boundary ? "graph.boundary" : "graph.partial")}
                </p>
              )}
              <div className="lineage-body">
                <div>
                  {mode === "list" ? (
                    list(visible.edges)
                  ) : (
                    <>
                      <ProvenanceGraph
                        nodes={visible.nodes}
                        edges={visible.edges}
                        root={root}
                        network={mode === "network"}
                        onNode={setSelected}
                        onEdge={setSelected}
                      />
                      <p className="lineage-key">
                        ? {t("origin.unreviewed")}　✓ {t("origin.reviewed")}　! {t("origin.disputed")}
                      </p>
                      <small>{t("graph.help")}</small>
                    </>
                  )}
                </div>
                <aside
                  ref={panel}
                  tabIndex={-1}
                  aria-label={t("graph.connections")}
                  className="lineage-panel form-card"
                  aria-live="polite"
                >
                  {typeof selected === "string" ? (
                    <>
                      <h3>{t("graph.connections")}</h3>
                      {links(selected)}
                      {list(relevant)}
                    </>
                  ) : (
                    <>
                      <button className="btn btn-secondary btn-sm" onClick={() => setSelected(root)}>
                        ← {t("graph.connections")}
                      </button>
                      {links(selected.parent)}
                      <p>↓ {selected.role}</p>
                      {links(selected.child)}
                      <Evidence key={selected.id} edge={selected} />
                    </>
                  )}
                </aside>
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}
export default function ProvenanceExplorer() {
  const { id } = useParams();
  const { t } = useTranslation();
  return (
    <div className="lineage">
      <h1>{t("graph.title")}</h1>
      <p>{t("origin.note")}</p>
      {id ? <Neighbourhood key={id} root={id} /> : <Picker />}
    </div>
  );
}
