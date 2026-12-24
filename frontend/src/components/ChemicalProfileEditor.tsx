import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  bases,
  scopes,
  states,
  units,
  profiles,
  type Options,
  type Profile,
  type Finding,
  type Scope,
  type State,
  type ProfileData,
} from "../api/chemicalProfiles";

const empty = (): Finding => ({
  compound_id: null,
  analyte: null,
  result_state: "reported_present",
  original_result: null,
  value: null,
  unit: null,
  lod: null,
  loq: null,
});
const measurement = (state: State) => ["quantified", "detected_below_loq", "not_detected"].includes(state);
const number = (s: string) => s.trim().replace(",", ".") || null;

export default function ChemicalProfileEditor({
  id,
  options,
  refresh,
  current,
  cancel,
  saved,
}: {
  id: string;
  options: Options;
  refresh: (options: Options) => void;
  current?: Profile;
  cancel: () => void;
  saved: (p: Profile) => void;
}) {
  const { t, i18n } = useTranslation();
  const [values, setValues] = useState<Finding[]>(current?.values ?? [empty()]);
  const [scope, setScope] = useState<Scope>(current?.scope ?? "strain_reference");
  const [sourceKey, setSourceKey] = useState(current ? current.source_id + ":" + current.source_version : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sources = options.sources.map((s) => ({
    id: s.id,
    version: s.version,
    title: s.title,
    kind: s.source_type,
  }));
  if (current && !sources.some((s) => s.id === current.source_id && s.version === current.source_version)) {
    sources.unshift({
      id: current.source_id,
      version: current.source_version,
      title: current.source_title,
      kind: current.source_kind,
    });
  }
  const source = sources.find((s) => s.id + ":" + s.version === sourceKey);
  const lab = source?.kind === "lab_report";
  const measured = values.some((v) => measurement(v.result_state));
  function change(index: number, fields: Partial<Finding>) {
    setValues((old) => old.map((v, i) => (i === index ? { ...v, ...fields } : v)));
  }
  function field(
    key:
      | "sample_ref"
      | "lot_ref"
      | "original_label"
      | "profile_date"
      | "laboratory"
      | "report_id"
      | "method"
      | "matrix",
    required = false,
  ) {
    return (
      <label>
        {t("profiles." + key)}
        <input
          className="input"
          type={key === "profile_date" ? "date" : "text"}
          required={required}
          name={key}
          maxLength={300}
          defaultValue={current?.[key] ?? ""}
        />
      </label>
    );
  }
  return (
    <form
      className="profile-editor"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const get = (k: string) => String(form.get(k) ?? "").trim() || null;
        if (!source) return;
        if (lab && scope === "strain_reference") {
          setError(t("profiles.labScope"));
          return;
        }
        if (measured && !lab) {
          setError(t("profiles.labRequired"));
          return;
        }
        const data: ProfileData = {
          scope,
          source_id: source.id,
          source_version: source.version,
          sample_ref: get("sample_ref"),
          lot_ref: get("lot_ref"),
          original_label: get("original_label"),
          profile_date: get("profile_date"),
          matrix: get("matrix"),
          basis: get("basis") as ProfileData["basis"],
          method: get("method"),
          laboratory: get("laboratory"),
          report_id: get("report_id"),
          context: get("context"),
          values: values.map((v) => ({
            ...v,
            value: number(v.value ?? ""),
            lod: number(v.lod ?? ""),
            loq: number(v.loq ?? ""),
            original_result: v.original_result?.trim() || null,
          })),
        };
        setError("");
        setBusy(true);
        try {
          saved(await profiles.save(id, data, current));
        } catch (err) {
          setError(
            t(
              err instanceof Error && err.message === "Version conflict"
                ? "refs.conflict"
                : "profiles.invalidForm",
            ),
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3>{t(current ? "profiles.edit" : "profiles.add")}</h3>
      <div className="profile-fields">
        <label>
          {t("refs.reference")}
          <select
            className="select"
            required
            name="source_id"
            value={sourceKey}
            onChange={(e) => setSourceKey(e.target.value)}
          >
            <option value="">—</option>
            {sources.map((s) => (
              <option key={s.id + ":" + s.version} value={s.id + ":" + s.version}>
                {s.title} · v{s.version}
              </option>
            ))}
          </select>
          {source && <small>{t("refs." + source.kind)}</small>}
        </label>
        <label>
          {t("profiles.scope")}
          <select
            name="scope"
            value={scope}
            className="select"
            onChange={(e) => setScope(e.target.value as Scope)}
          >
            {scopes.map((s) => (
              <option key={s} value={s}>
                {t("profiles." + s)}
              </option>
            ))}
          </select>
        </label>
        {scope === "sample" && field("sample_ref", true)}
        {scope === "material_lot" && field("lot_ref", true)}
        {field("original_label")}
        {field("profile_date")}
      </div>
      <Link to="/library" target="_blank" rel="noopener">
        {t("refs.manage")} ↗
      </Link>
      <button
        className="btn btn-secondary btn-sm"
        type="button"
        onClick={() =>
          profiles
            .options()
            .then(refresh)
            .catch(() => setError(t("refs.error")))
        }
      >
        {t("profiles.refresh")}
      </button>
      {lab && scope === "strain_reference" && <p>{t("profiles.labScope")}</p>}
      {(lab || measured || scope !== "strain_reference") && (
        <div className="profile-fields">
          {field("matrix", measured)}
          <label>
            {t("profiles.basis")}
            <select className="select" name="basis" required={measured} defaultValue={current?.basis ?? ""}>
              <option value="">—</option>
              {bases.map((b) => (
                <option value={b} key={b}>
                  {t("profiles." + b)}
                </option>
              ))}
            </select>
          </label>
          {field("laboratory")}
          {field("report_id")}
          {field("method")}
        </div>
      )}
      <label>
        {t("profiles.context")}
        <textarea
          className="textarea"
          name="context"
          maxLength={4000}
          defaultValue={current?.context ?? ""}
        />
      </label>
      {!options.catalog.length && <Link to="/terpenes">{t("catalog.pending")}</Link>}
      {values.map((v, i) => (
        <fieldset key={i}>
          <legend>
            {t("profiles.finding")} {i + 1}
          </legend>
          <div className="profile-fields">
            <label>
              {t("profiles.compound")}
              <select
                name="compound_id"
                required
                className="select"
                value={v.analyte !== null ? "unresolved" : (v.compound_id ?? "")}
                onChange={(e) =>
                  change(
                    i,
                    e.target.value === "unresolved"
                      ? { compound_id: null, analyte: "" }
                      : { compound_id: e.target.value || null, analyte: null },
                  )
                }
              >
                <option value="">—</option>
                <option value="unresolved">{t("profiles.unresolved")}</option>
                {options.catalog.map((c) => (
                  <option
                    key={c.id}
                    value={c.id}
                    disabled={values.some((row, j) => i !== j && row.compound_id === c.id)}
                  >
                    {i18n.language.startsWith("de") ? c.name_de : c.name_en}
                  </option>
                ))}
              </select>
            </label>
            {v.analyte !== null && (
              <label>
                {t("profiles.analyte")}
                <input
                  className="input"
                  required
                  maxLength={300}
                  value={v.analyte}
                  onChange={(e) => change(i, { analyte: e.target.value })}
                />
              </label>
            )}
            <label>
              {t("profiles.state")}
              <select
                className="select"
                name="result_state"
                value={v.result_state}
                onChange={(e) => {
                  const state = e.target.value as State;
                  change(i, {
                    result_state: state,
                    value: state === "quantified" ? v.value : null,
                    ...(measurement(state) ? {} : { lod: null, loq: null, unit: null }),
                  });
                }}
              >
                {states.map((s) => (
                  <option key={s} value={s} disabled={!lab && measurement(s)}>
                    {t("profiles." + s)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("profiles.original")}
              <input
                className="input"
                maxLength={300}
                value={v.original_result ?? ""}
                onChange={(e) => change(i, { original_result: e.target.value })}
              />
            </label>
            {measurement(v.result_state) && (
              <>
                {(["value", "lod", "loq"] as const).map(
                  (k) =>
                    (k !== "value" || v.result_state === "quantified") && (
                      <label key={k}>
                        {t("profiles." + k)}
                        <input
                          className="input"
                          name={k}
                          required={k === "value"}
                          inputMode="decimal"
                          pattern="[0-9]{1,12}([.,][0-9]{1,18})?"
                          value={v[k] ?? ""}
                          onChange={(e) => change(i, { [k]: e.target.value })}
                        />
                      </label>
                    ),
                )}
                <label>
                  {t("profiles.unit")}
                  <select
                    name="unit"
                    className="select"
                    required={v.result_state === "quantified" || !!v.lod || !!v.loq}
                    value={v.unit ?? ""}
                    onChange={(e) => change(i, { unit: (e.target.value || null) as Finding["unit"] })}
                  >
                    <option value="">—</option>
                    {units.map((u) => (
                      <option key={u}>{u}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
          </div>
          {values.length > 1 && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setValues(values.filter((_, j) => i !== j))}
            >
              {t("profiles.removeRow")}
            </button>
          )}
        </fieldset>
      ))}
      {error && <p role="alert">{error}</p>}
      <div className="profile-actions">
        <button
          className="btn btn-secondary"
          type="button"
          disabled={values.length >= 100}
          onClick={() => setValues([...values, empty()])}
        >
          {t("profiles.addRow")}
        </button>
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {t("refs.save")}
        </button>
        <button className="btn btn-secondary" type="button" onClick={cancel}>
          {t("refs.cancel")}
        </button>
      </div>
    </form>
  );
}
