import { useState } from "react";
import { useTranslation } from "react-i18next";
import { kinds, references, type Source } from "../api/sources";
import { useAuth } from "../context/AuthContext";

export default function SourceEditor({ source, saved }: { source?: Source; saved: (s: Source) => void }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [kind, setKind] = useState<Source["source_type"]>(source?.source_type ?? "literature");
  const [shared, setShared] = useState(source?.visibility === "public");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="source-editor form-card"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const read = (key: string) => String(form.get(key) ?? "").trim();
        setBusy(true);
        setError("");
        try {
          saved(
            await references.save(
              {
                title: read("title"),
                source_type: kind,
                visibility: shared ? "public" : "private",
                url: read("url") || null,
                locator: read("locator") || null,
                retrieved_at: read("retrieved_at") || null,
                document_ref: shared ? null : read("document_ref") || null,
                notes: shared ? null : read("notes") || null,
              },
              source,
            ),
          );
        } catch (err) {
          setError(
            err instanceof Error && err.message === "Version conflict"
              ? t("refs.conflict")
              : t("refs.invalid"),
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2>{t(source ? "refs.correct" : "refs.new")}</h2>
      <label>
        {t("refs.title")}
        <input className="input" name="title" required maxLength={300} defaultValue={source?.title} />
      </label>
      <label>
        {t("refs.kind")}
        <select
          className="select"
          value={kind}
          onChange={(e) => setKind(e.target.value as Source["source_type"])}
        >
          {kinds.map((k) => (
            <option key={k} value={k} disabled={shared && k === "user_assertion"}>
              {t("refs." + k)}
            </option>
          ))}
        </select>
      </label>
      {!source && user?.is_superuser && kind !== "user_assertion" && (
        <label>
          <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />{" "}
          {t("refs.publish")}
        </label>
      )}
      <small>
        {t(shared ? "refs.warning" : kind === "user_assertion" ? "refs.personal" : "refs.requirement")}
      </small>
      <label>
        URL
        <input
          className="input"
          name="url"
          type="url"
          pattern="https?://.+"
          required={shared}
          defaultValue={source?.url ?? ""}
        />
      </label>
      {!shared && (
        <label>
          {t("refs.document")}
          <input
            className="input"
            name="document_ref"
            maxLength={500}
            defaultValue={source?.document_ref ?? ""}
          />
        </label>
      )}
      <label>
        {t("refs.locator")}
        <input className="input" name="locator" maxLength={500} defaultValue={source?.locator ?? ""} />
      </label>
      <label>
        {t("refs.retrieved")}
        <input className="input" name="retrieved_at" type="date" defaultValue={source?.retrieved_at ?? ""} />
      </label>
      {!shared && (
        <label>
          {t("refs.notes")}
          <textarea className="textarea" name="notes" maxLength={12000} defaultValue={source?.notes ?? ""} />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="btn btn-primary" type="submit" disabled={busy}>
        {t("refs.save")}
      </button>
    </form>
  );
}
