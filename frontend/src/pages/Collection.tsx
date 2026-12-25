import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Archive, Boxes, Box, Tag, Plus } from "lucide-react";
import {
  collection,
  activeSources,
  type Inventory,
  type Kind,
  type Entry,
  type Links,
} from "../api/collection";
import type { Source } from "../api/sources";
import { useAuth } from "../context/AuthContext";
import { useStrainOptions } from "../hooks/useStrainOptions";

const levels = ["accession", "lot", "specimen"] as const;
const next = { accession: "lot", lot: "specimen", specimen: null } as const;
type Mode = Kind | "observation";
const icons = { accession: Boxes, lot: Box, specimen: Tag };

function Editor({
  mode,
  sources,
  links,
  inventory,
  busy,
  save,
  cancel,
}: {
  mode: Mode;
  sources: Source[];
  links: Links;
  inventory: Inventory;
  busy: boolean;
  save: (data: object) => void;
  cancel: () => void;
}) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [type, setType] = useState("text");
  const [basis, setBasis] = useState("direct");
  const field = (k: string, required = false, opts: { placeholder?: string; defaultValue?: string } = {}) => (
    <label>
      {t("collection." + k)}
      <input className="input" name={k} required={required} maxLength={300} {...opts} />
    </label>
  );
  return (
    <form
      className="collection-editor"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const data: Record<string, unknown> = {};
        form.forEach((v, k) => {
          if (String(v).trim()) data[k] = String(v).trim();
        });
        const ref = sources.find((s) => s.id === data.source_id);
        if (ref) data.source_version = ref.version;
        if (type === "category")
          data.vocabulary = String(data.vocabulary ?? "")
            .split("\n")
            .map((v) => v.trim())
            .filter(Boolean);
        save(data);
      }}
    >
      <fieldset disabled={busy}>
        <h3>{t("collection.add_" + mode)}</h3>
        {mode === "observation" ? (
          <>
            {field("trait", true)}
            <label>
              {t("collection.type")}
              <select
                className="input"
                name="value_type"
                value={type}
                onChange={(e) => setType(e.target.value)}
              >
                {["text", "number", "category", "missing"].map((k) => (
                  <option key={k} value={k}>
                    {t("collection." + k)}
                  </option>
                ))}
              </select>
            </label>
            {type === "category" && (
              <label>
                {t("collection.vocabulary")}
                <textarea className="textarea" name="vocabulary" required />
              </label>
            )}
            {type !== "missing" && (
              <label key={type}>
                {t("collection.value")}
                <textarea className="textarea" name="value" required maxLength={12000} />
              </label>
            )}
            {type === "number" && field("unit", true, { placeholder: t("collection.units") })}
            {field("observed", false, { placeholder: t("collection.date") })}
            <label>
              {t("collection.basis")}
              <select name="basis" className="input" value={basis} onChange={(e) => setBasis(e.target.value)}>
                {["direct", "source"].map((k) => (
                  <option key={k} value={k}>
                    {t("collection." + k)}
                  </option>
                ))}
              </select>
            </label>
            <div key={basis}>
              {field("observer", basis === "direct", {
                defaultValue: basis === "direct" ? user?.username : "",
              })}
            </div>
            {field("method", true)}
          </>
        ) : (
          <>
            <p>{t("collection.hint_" + mode)}</p>
            {field("label", true)}
            {mode !== "specimen" && field("acquired", false, { placeholder: t("collection.date") })}
            {mode === "lot" && (
              <label>
                {t("collection.seed")}
                <select className="input" name="seed_id">
                  <option value="">—</option>
                  {links.seeds
                    .filter((s) => !inventory.objects.some((o) => o.seed_id === s.id && !o.archived_at))
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {[
                          s.source,
                          s.purchase_date,
                          s.id.slice(0, 8),
                          t("collection.stock", { count: s.quantity }),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {mode === "specimen" && (
              <label>
                {t("collection.grow")}
                <select name="grow_id" className="input">
                  <option value="">—</option>
                  {links.grows.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} · {g.start_date} · {g.id.slice(0, 8)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </>
        )}
        <label>
          {t("refs.reference")}
          <select name="source_id" className="input" required={basis === "source"}>
            <option value="">—</option>
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} · v{s.version} · {s.id.slice(0, 8)}
              </option>
            ))}
          </select>
        </label>
        <Link to="/library" target="_blank" rel="noopener">
          {t("refs.library")} ↗
        </Link>
        <label>
          {t("refs.notes")}
          <textarea name="notes" className="textarea" maxLength={12000} />
        </label>
        <div className="collection-actions">
          <button type="submit" className="btn btn-primary">
            {t("refs.save")}
          </button>
          <button type="button" className="btn btn-secondary" onClick={cancel}>
            {t("refs.cancel")}
          </button>
        </div>
      </fieldset>
    </form>
  );
}

function Workspace({ sid }: { sid: string }) {
  const { t, i18n } = useTranslation();
  const [inventory, setInventory] = useState<Inventory>();
  const [links, setLinks] = useState<Links>();
  const [sources, setSources] = useState<Source[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState("");
  const [mode, setMode] = useState<Mode>();
  const [history, setHistory] = useState(false);
  const api = collection(sid);
  const [params] = useSearchParams();
  const requested = params.get("object");
  useEffect(() => {
    let active = true;
    const service = collection(sid);
    Promise.all([service.read(), service.links(), activeSources()])
      .then(([rows, refs, src]) => {
        if (active) {
          setInventory(rows);
          setLinks(refs);
          setSources(src);
          setSelected(
            rows.objects.find((o) => o.id === requested && !o.archived_at)?.id ??
              rows.objects.find((o) => !o.archived_at)?.id ??
              "",
          );
        }
      })
      .catch(() => {
        if (active) setError(t("refs.error"));
      });
    return () => {
      active = false;
    };
  }, [sid, t, requested]);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      const message = e instanceof Error ? e.message : "";
      setError(
        t(
          message === "Active children"
            ? "collection.children"
            : message === "Seed already assigned"
              ? "collection.assigned"
              : "collection.invalid",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  if (!inventory || !links) return <p role="status">{error || t("common.loading")}</p>;
  const items = inventory.objects.filter((o) => history || !o.archived_at);
  const item = items.find((o) => o.id === selected);
  const child = item && next[item.kind];
  const seed = links.seeds.find((s) => s.id === item?.seed_id);
  const grow = links.grows.find((g) => g.id === item?.grow_id);
  const observations = inventory.observations.filter(
    (o) => o.target_id === selected && (history || !o.archived_at),
  );
  function select(id: string) {
    setSelected(id);
    setMode(undefined);
    setError("");
  }
  function tree(parent: string | null) {
    const rows = items.filter((o) => o.parent_id === parent);
    if (!rows.length) return null;
    return (
      <ul>
        {rows.map((o) => {
          const Icon = icons[o.kind];
          return (
            <li key={o.id}>
              <button
                className="collection-item"
                disabled={busy}
                aria-pressed={o.id === selected}
                onClick={() => select(o.id)}
              >
                <Icon size={16} />
                <span>
                  <strong>{o.label}</strong>
                  <small>
                    {t("collection." + o.kind)} · {o.id.slice(0, 8)}{" "}
                    {o.archived_at && t("collection.archived")}
                  </small>
                </span>
              </button>
              {tree(o.id)}
            </li>
          );
        })}
      </ul>
    );
  }
  function metadata(row: Entry, observation = false) {
    const date = (v: string) => new Date(v + "Z").toLocaleString(i18n.language);
    return (
      <>
        {row.notes && <p>{row.notes}</p>}
        {row.source_id ? (
          <Link to={"/library/" + row.source_id}>
            {row.source_title} · v{row.source_version} {row.source_withdrawn && t("research.withdrawn")}
          </Link>
        ) : (
          <small>{t("collection.unsourced")}</small>
        )}
        <small>
          {t("collection.created")} {date(row.created_at)}
        </small>
        {row.archived_at ? (
          <p>
            {t("collection.archived")} · {date(row.archived_at)} · {row.archive_reason}
          </p>
        ) : (
          <details className="collection-archive" key={row.id}>
            <summary>
              <Archive size={14} /> {t("collection.archive")}
            </summary>
            <p>{t("collection.archiveHint")}</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const reason = String(new FormData(e.currentTarget).get("reason"));
                run(async () => {
                  const result = await api.archive(row.id, reason, observation);
                  setInventory(result);
                  if (!observation) select(result.objects.find((o) => !o.archived_at)?.id ?? "");
                });
              }}
            >
              <label>
                {t("origin.reason")}
                <input className="input" required name="reason" maxLength={12000} />
              </label>
              <button className="btn btn-secondary" disabled={busy}>
                {t("collection.archive")}
              </button>
            </form>
          </details>
        )}
      </>
    );
  }
  function add(k: Mode) {
    return (
      <button
        className="btn btn-secondary btn-sm"
        data-add={k}
        disabled={busy}
        onClick={() => {
          setMode(k);
          setError("");
          activeSources()
            .then(setSources)
            .catch(() => setError(t("refs.error")));
        }}
      >
        <Plus size={16} />
        {t("collection.add_" + k)}
      </button>
    );
  }
  return (
    <>
      <div className="collection-actions">
        {levels.map((k) => (
          <span className="collection-count" key={k}>
            {t("collection." + k)} · {items.filter((o) => o.kind === k).length}
          </span>
        ))}
      </div>
      <div className="collection-grid">
        <div className="form-card">
          {add("accession")}
          <label className="collection-history">
            <input
              type="checkbox"
              checked={history}
              disabled={busy}
              onChange={(e) => {
                setHistory(e.target.checked);
                if (item?.archived_at) select("");
              }}
            />{" "}
            {t("collection.history")}
          </label>
          {tree(null) ?? <p>{t("collection.empty")}</p>}
        </div>
        <section className="form-card collection-detail">
          {error && <p role="alert">{error}</p>}
          {mode ? (
            <>
              <p>{mode !== "accession" && item && t("collection." + item.kind) + " · " + item.label}</p>
              <Editor
                key={mode}
                mode={mode}
                sources={sources}
                inventory={inventory}
                links={links}
                busy={busy}
                cancel={() => setMode(undefined)}
                save={(data) =>
                  run(async () => {
                    if (mode === "observation") {
                      const row = await api.observe({ ...data, target_id: selected });
                      setInventory({ ...inventory, observations: [...inventory.observations, row] });
                    } else {
                      const row = await api.add({
                        ...data,
                        kind: mode,
                        parent_id: mode === "accession" ? null : selected,
                      });
                      setInventory({ ...inventory, objects: [...inventory.objects, row] });
                      select(row.id);
                    }
                    setMode(undefined);
                  })
                }
              />
            </>
          ) : item ? (
            <>
              <small>
                {t("collection." + item.kind)} · {item.id}
              </small>
              <h2>{item.label}</h2>
              {item.acquired && (
                <p>
                  {t("collection.acquired")} · {item.acquired}
                </p>
              )}
              {seed && (
                <p>
                  <Link to="/seeds">
                    {t("collection.seed")} · {seed.id.slice(0, 8)}
                  </Link>{" "}
                  · {t("collection.stock", { count: seed.quantity })} · {seed.source} {seed.purchase_date}
                </p>
              )}
              {grow && (
                <p>
                  <Link to={"/grows/" + grow.id}>
                    {grow.name} · {grow.start_date}
                  </Link>
                </p>
              )}
              {metadata(item)}
              {!item.archived_at && (
                <div className="collection-actions">
                  {child && add(child)}
                  {add("observation")}
                </div>
              )}
              <h3>
                {t("collection.observations")} ({observations.length})
              </h3>
              <p>{t("collection.scope")}</p>
              {observations.map((o) => (
                <article key={o.id}>
                  <strong>
                    {o.trait} · {o.value ?? t("collection.missing")} {o.unit}
                  </strong>
                  <p>
                    {o.observed ?? t("collection.unknown")} · {t("collection." + o.basis)} · {o.observer} ·{" "}
                    {o.method}
                  </p>
                  {o.vocabulary && <small>{o.vocabulary.join(" · ")}</small>}
                  {metadata(o, true)}
                </article>
              ))}
            </>
          ) : (
            <p>{t("collection.hint_accession")}</p>
          )}
        </section>
      </div>
    </>
  );
}
export default function Collection() {
  const { id } = useParams();
  const { t } = useTranslation();
  const [error, setError] = useState("");
  const strains = useStrainOptions(setError);
  const navigate = useNavigate();
  return (
    <div className="collection">
      <h1>{t("collection.title")}</h1>
      <p>{t("collection.intro")}</p>
      {error && <p role="alert">{error}</p>}
      <div className="collection-actions">
        <label>
          {t("graph.strain")}
          <select
            className="input"
            value={id ?? ""}
            onChange={(e) => navigate("/collection/" + e.target.value)}
          >
            <option value="">—</option>
            {strains.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {s.id.slice(0, 8)}
              </option>
            ))}
          </select>
        </label>
        {id && (
          <>
            <Link to={"/strains/" + id}>{t("nav.strains")}</Link>
            <Link to={"/lineage/" + id}>{t("graph.title")}</Link>
          </>
        )}
      </div>
      {id && <Workspace key={id} sid={id} />}
    </div>
  );
}
