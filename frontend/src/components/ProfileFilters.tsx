import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ListFilter } from "lucide-react";
import { profiles, bases, units, scopes, states, type Options } from "../api/chemicalProfiles";
import { kinds } from "../api/sources";

export default function ProfileFilters({
  apply,
  active,
}: {
  apply: (params: string) => void;
  active: boolean;
}) {
  const { t, i18n } = useTranslation();
  const [options, setOptions] = useState<Options>();
  const [error, setError] = useState("");
  const [missing, setMissing] = useState(false);
  const [range, setRange] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [family, setFamily] = useState(false);
  const [state, setState] = useState("");
  function reset() {
    setMissing(false);
    setRange(false);
    setSelected([]);
    setFamily(false);
    setState("");
    setError("");
    apply("");
  }
  const canRange = selected.length === 1 && !family && (!state || state === "quantified");
  return (
    <details
      className="profile-filters form-card"
      onToggle={(e) => {
        if (e.currentTarget.open && !options)
          profiles
            .options()
            .then(setOptions)
            .catch(() => setError(t("refs.error")));
      }}
    >
      <summary>
        <ListFilter size={17} /> {t("profiles.filter")} {active && " · " + t("profiles.active")}
      </summary>
      <form
        onReset={reset}
        onSubmit={(e) => {
          e.preventDefault();
          const params = new URLSearchParams();
          for (const [key, value] of new FormData(e.currentTarget).entries()) {
            if (typeof value === "string" && value.trim())
              params.append(
                key,
                ["minimum", "maximum"].includes(key) ? value.trim().replace(",", ".") : value.trim(),
              );
          }
          if (range && canRange && !missing && !params.has("minimum") && !params.has("maximum")) {
            setError(t("profiles.enterRange"));
            return;
          }
          setError("");
          apply(params.toString());
        }}
      >
        <div className="profile-actions">
          <label>
            <input type="checkbox" name="in_stock" value="true" /> {t("profiles.stock")}
          </label>
          <label>
            <input
              type="checkbox"
              name="missing_profiles"
              value="true"
              checked={missing}
              onChange={(e) => setMissing(e.target.checked)}
            />{" "}
            {t("profiles.missing")}
          </label>
        </div>
        <fieldset disabled={missing}>
          <legend>{t("profiles.compound")}</legend>
          {!options?.catalog.length && <p>{t("catalog.pending")}</p>}
          <div className="compound-choices">
            {options?.catalog.map((c) => (
              <label key={c.id}>
                <input
                  type="checkbox"
                  name="compound_ids"
                  value={c.id}
                  data-slug={c.slug}
                  checked={selected.includes(c.id)}
                  onChange={(e) =>
                    setSelected(e.target.checked ? [...selected, c.id] : selected.filter((k) => k !== c.id))
                  }
                />{" "}
                {i18n.language.startsWith("de") ? c.name_de : c.name_en}
              </label>
            ))}
          </div>
          <div className="profile-fields">
            <label>
              {t("profiles.match")}
              <select className="select" name="compound_match" disabled={!selected.length}>
                <option value="any">{t("profiles.any")}</option>
                <option value="all">{t("profiles.all")}</option>
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                name="include_family"
                value="true"
                disabled={!selected.length}
                checked={family}
                onChange={(e) => setFamily(e.target.checked)}
              />{" "}
              {t("profiles.family")}
            </label>
            <label>
              {t("profiles.scope")}
              <select name="scope" className="select">
                <option value="">—</option>
                {scopes.map((s) => (
                  <option key={s} value={s}>
                    {t("profiles." + s)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("profiles.state")}
              <select
                name="result_state"
                className="select"
                value={state}
                onChange={(e) => setState(e.target.value)}
              >
                <option value="">{selected.length ? t("profiles.positive") : "—"}</option>
                {states.map((s) => (
                  <option key={s} value={s}>
                    {t("profiles." + s)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("refs.kind")}
              <select className="select" name="source_kind">
                <option value="">—</option>
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {t("refs." + k)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("refs.reference")}
              <select className="select" name="source_id">
                <option value="">—</option>
                {options?.sources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("profiles.since")}
              <input type="date" name="since" className="input" />
            </label>
          </div>
          <label>
            <input
              type="checkbox"
              data-range=""
              disabled={!canRange}
              checked={range && canRange}
              onChange={(e) => setRange(e.target.checked)}
            />{" "}
            {t("profiles.range")}
          </label>
          <small>{t("profiles.compare")}</small>
          {range && canRange && (
            <div className="profile-fields">
              {["minimum", "maximum"].map((k) => (
                <label key={k}>
                  {t("profiles." + k)}
                  <input
                    name={k}
                    className="input"
                    inputMode="decimal"
                    pattern="[0-9]{1,12}([.,][0-9]{1,18})?"
                  />
                </label>
              ))}
              <label>
                {t("profiles.unit")}
                <select name="unit" required className="select">
                  <option value="">—</option>
                  {units.map((u) => (
                    <option key={u}>{u}</option>
                  ))}
                </select>
              </label>
              <label>
                {t("profiles.matrix")}
                <input name="matrix" className="input" required maxLength={300} />
              </label>
              <label>
                {t("profiles.basis")}
                <select name="basis" className="select" required>
                  <option value="">—</option>
                  {bases
                    .filter((b) => b !== "unknown")
                    .map((b) => (
                      <option key={b} value={b}>
                        {t("profiles." + b)}
                      </option>
                    ))}
                </select>
              </label>
            </div>
          )}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <div className="profile-actions">
          <button className="btn btn-primary" type="submit">
            {t("profiles.apply")}
          </button>
          <button className="btn btn-secondary" type="reset">
            {t("catalog.reset")}
          </button>
        </div>
      </form>
    </details>
  );
}
