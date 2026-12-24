import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "../api/client";
import { references, type Source } from "../api/sources";
import { effects, studies, directions, materials, type Preview, type Study } from "../api/evidence";
import { useAuth } from "../context/AuthContext";

export function StudyCard({ item }: { item: Study }) {
  const { t, i18n } = useTranslation();
  const d = i18n.language.startsWith("en") && item.translation ? item.translation : item;
  return (
    <article className="study-card">
      <strong>
        {t("research." + item.effect)} · {t("research." + item.direction)}
      </strong>
      <div>
        {[item.study_type, item.material, item.secondary ? "secondary" : "primary"]
          .map((k) => t("research." + k))
          .join(" · ")}
      </div>
      <p>
        {d.population} · {d.endpoint}
      </p>
      <p>{d.summary}</p>
      <p>
        <b>{t("research.limitations")}</b> {d.limitations}
      </p>
      {item.context_only && <p>{t("research.context")}</p>}
      <a href={item.url} target="_blank" rel="noopener noreferrer">
        {item.source_title ?? item.title}
      </a>{" "}
      · {item.locator}
      {item.reviewed_at && (
        <small>
          v{item.source_version} · {item.catalog_version} · {t("research.reviewed")}{" "}
          {new Date(item.reviewed_at).toLocaleDateString(i18n.language)}
        </small>
      )}
    </article>
  );
}

export default function CompoundEvidencePanel({ id }: { id: string }) {
  const { user } = useAuth();
  const { t } = useTranslation();
  const path = "/compounds/" + id + "/evidence";
  const [items, setItems] = useState<Study[]>();
  const [preview, setPreview] = useState<Preview>();
  const [refs, setRefs] = useState<Source[]>([]);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api
      .get<Study[]>(path)
      .then(setItems)
      .catch(() => setError(true));
  }, [path]);
  async function review() {
    try {
      setPreview(await api.get<Preview>(path + "/review"));
      const rows: Source[] = [];
      for (;;) {
        const page = await references.search("", rows.length);
        rows.push(...page.items);
        if (!page.items.length || rows.length >= page.total) break;
      }
      setRefs(
        rows.filter(
          (s) => s.visibility === "public" && s.source_type === "literature" && s.url && !s.withdrawn_at,
        ),
      );
    } catch {
      setError(true);
    }
  }
  async function save(action: () => Promise<unknown>) {
    setBusy(true);
    setError(false);
    try {
      await action();
      setItems(await api.get<Study[]>(path));
      await review();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="evidence-panel">
      <p>{t("research.gap")}</p>
      {error && <p role="alert">{t("refs.error")}</p>}
      <div className="published-evidence">
        {items?.length === 0 && <p>{t("research.empty")}</p>}
        {items?.map((item) => (
          <div key={item.id}>
            <StudyCard item={item} />
            {user?.is_superuser && (
              <button
                disabled={busy}
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  if (confirm(t("research.confirm"))) save(() => api.delete(path + "/" + item.id));
                }}
              >
                {t("research.withdraw")}
              </button>
            )}
          </div>
        ))}
      </div>
      {user?.is_superuser && (
        <details
          className="evidence-admin"
          onToggle={(e) => {
            if (e.currentTarget.open) review();
          }}
        >
          <summary>{t("research.review")}</summary>
          {!!preview?.items.length && (
            <>
              {preview.items.map((item, i) => (
                <StudyCard key={i} item={item} />
              ))}
              <button
                className="btn btn-primary approve-evidence"
                disabled={busy}
                onClick={() => save(() => api.post(path + "/approve", { version: preview.version }))}
              >
                {t("research.approve")} · {preview.version}
              </button>
            </>
          )}
          <details>
            <summary>{t("research.manual")}</summary>
            <p>{t("research.public")}</p>
            {!!refs.length && (
              <form
                className="statement-editor"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const data = new FormData(form);
                  const source = refs.find((s) => s.id === data.get("source_id"));
                  if (source)
                    save(async () => {
                      await api.post(path, {
                        ...Object.fromEntries(data),
                        source_version: source.version,
                        secondary: data.has("secondary"),
                        context_only: data.has("context_only"),
                      });
                      form.reset();
                    });
                }}
              >
                <label>
                  {t("refs.reference")}
                  <select className="input" required name="source_id">
                    <option value="">—</option>
                    {refs.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title} · v{s.version}
                      </option>
                    ))}
                  </select>
                </label>
                {Object.entries({
                  effect: effects,
                  study_type: studies,
                  material: materials,
                  direction: directions,
                }).map(([name, list]) => (
                  <label key={name}>
                    {t("research." + name)}
                    <select className="input" name={name} required>
                      <option value="">—</option>
                      {list.map((k) => (
                        <option key={k} value={k}>
                          {t("research." + k)}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                {["locator", "population", "endpoint", "summary", "limitations"].map((k) => (
                  <label key={k}>
                    {t(k === "locator" ? "refs.locator" : "research." + k)}
                    <textarea
                      className="textarea"
                      required
                      name={k}
                      maxLength={["summary", "limitations"].includes(k) ? 12000 : 300}
                    />
                  </label>
                ))}
                {["secondary", "context_only"].map((k) => (
                  <label key={k}>
                    <input type="checkbox" name={k} />
                    {t("research." + k)}
                  </label>
                ))}
                <button disabled={busy} className="btn btn-primary">
                  {t("research.approve")}
                </button>
              </form>
            )}
          </details>
        </details>
      )}
    </div>
  );
}
