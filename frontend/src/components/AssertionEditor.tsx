import { useState } from "react";
import { useTranslation } from "react-i18next";
import { references, type Source, type Statement } from "../api/sources";

export default function AssertionEditor({
  source,
  current,
  saved,
}: {
  source: Source;
  current?: Statement;
  saved: (a: Statement) => void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="statement-editor"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        setBusy(true);
        try {
          const row = await references.saveStatement(
            source,
            String(data.get("raw_statement")),
            String(data.get("locator")).trim() || null,
            current,
            data.has("update"),
          );
          form.reset();
          setError("");
          saved(row);
        } catch (err) {
          setError(
            err instanceof Error && err.message === "Version conflict" ? t("refs.conflict") : t("refs.error"),
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        {t("refs.statement")}
        <textarea
          name="raw_statement"
          required
          maxLength={12000}
          rows={3}
          className="textarea"
          defaultValue={current?.raw_statement ?? ""}
        />
      </label>
      <label>
        {t("refs.locator")}
        <input className="input" name="locator" maxLength={500} defaultValue={current?.locator ?? ""} />
      </label>
      {current && current.source_version !== source.version && (
        <label>
          <input name="update" type="checkbox" /> {t("refs.update", { version: source.version })}
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="btn btn-primary" type="submit" disabled={busy}>
        {t(current ? "refs.save" : "refs.add")}
      </button>
    </form>
  );
}
