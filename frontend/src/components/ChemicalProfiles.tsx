import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Plus, FlaskConical } from "lucide-react";
import ChemicalProfileEditor from "./ChemicalProfileEditor";
import ConfirmModal from "./ConfirmModal";
import { profiles, type Options, type Profile } from "../api/chemicalProfiles";

function RecordDetails({ row, options }: { row: Profile; options: Options }) {
  const { t, i18n } = useTranslation();
  const scope = [t("profiles." + row.scope), row.sample_ref || row.lot_ref].filter(Boolean).join(" · ");
  return (
    <div className="profile-details">
      <h3>{scope}</h3>
      <Link to={"/library/" + row.source_id}>
        {row.source_title} · v{row.source_version}
      </Link>
      <small>
        {t("refs." + row.source_kind)} · {t("refs.unreviewed")} · v{row.version} ·{" "}
        {new Date(row.created_at + "Z").toLocaleString()}
      </small>
      <dl>
        {(
          [
            "original_label",
            "profile_date",
            "matrix",
            "basis",
            "laboratory",
            "method",
            "report_id",
            "context",
          ] as const
        ).map(
          (k) =>
            row[k] && (
              <div key={k}>
                <dt>{t("profiles." + k)}</dt>
                <dd>{k === "basis" ? t("profiles." + row.basis) : row[k]}</dd>
              </div>
            ),
        )}
      </dl>
      {row.values.map((v, i) => {
        const c = options.catalog.find((x) => x.id === v.compound_id);
        const unit = v.unit ? " " + v.unit : "";
        return (
          <div className="profile-value" data-state={v.result_state} key={i}>
            {c ? (
              <Link className="compound-chip" to={"/terpenes/" + c.id}>
                <FlaskConical size={15} />
                {i18n.language.startsWith("de") ? c.name_de : c.name_en} · {t("refs." + row.source_kind)} ·{" "}
                {scope}
              </Link>
            ) : (
              <strong>
                {t("profiles.unresolved")} · {v.analyte || v.compound_id}
              </strong>
            )}
            <p>
              {t("profiles." + v.result_state)}{" "}
              {v.value !== null && (
                <strong>
                  {v.value}
                  {unit}
                </strong>
              )}
            </p>
            {v.original_result && (
              <p>
                {t("profiles.original")} · {v.original_result}
              </p>
            )}
            {v.lod && (
              <span>
                LOD {v.lod}
                {unit}{" "}
              </span>
            )}
            {v.loq && (
              <span>
                LOQ {v.loq}
                {unit}
              </span>
            )}
            {v.result_state === "not_detected" && <small>{t("profiles.noAbsence")}</small>}
          </div>
        );
      })}
    </div>
  );
}

function History({ row, options }: { row: Profile; options: Options }) {
  const { t } = useTranslation();
  const [versions, setVersions] = useState<Profile[]>([]);
  const [error, setError] = useState(false);
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open)
          profiles
            .history(row)
            .then(setVersions)
            .catch(() => setError(true));
      }}
    >
      <summary>{t("refs.history")}</summary>
      {error && <p role="alert">{t("refs.error")}</p>}
      {versions.slice(1).map((v) => (
        <RecordDetails key={v.version} row={v} options={options} />
      ))}
    </details>
  );
}

export default function ChemicalProfiles({ id }: { id: string }) {
  const { t } = useTranslation();
  const [options, setOptions] = useState<Options>();
  const [rows, setRows] = useState<Profile[]>([]);
  const [editing, setEditing] = useState<Profile | "new">();
  const [target, setTarget] = useState<Profile>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all([profiles.options(), profiles.list(id)])
      .then(([opts, list]) => {
        if (active) {
          setRows(list);
          setOptions(opts);
        }
      })
      .catch(() => {
        if (active) setError(t("refs.error"));
      });
    return () => {
      active = false;
    };
  }, [id, t]);
  async function remove() {
    if (!target) return;
    setTarget(undefined);
    try {
      await profiles.remove(target);
      setRows((old) => old.filter((r) => r.id !== target.id));
      setError("");
    } catch {
      setError(t("refs.conflict"));
    }
  }
  function editor(row?: Profile) {
    return (
      options && (
        <ChemicalProfileEditor
          id={id}
          refresh={setOptions}
          options={options}
          current={row}
          cancel={() => setEditing(undefined)}
          saved={(p) => {
            setRows((old) => [p, ...old.filter((r) => r.id !== p.id)]);
            setEditing(undefined);
            setError("");
          }}
        />
      )
    );
  }
  return (
    <section className="form-card chemical-profiles">
      <div className="profile-actions">
        <h2>{t("profiles.title")}</h2>
        {options && !editing && (
          <button
            type="button"
            className="btn btn-secondary btn-sm profile-add"
            onClick={() => setEditing("new")}
          >
            <Plus size={16} />
            {t("profiles.add")}
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {editing === "new" && editor()}
      {options && !editing && !rows.length && <p>{t("profiles.empty")}</p>}
      {options &&
        rows.map((row) => (
          <article key={row.id + ":" + row.version} className="profile-record">
            {editing === row ? (
              editor(row)
            ) : (
              <>
                <RecordDetails row={row} options={options} />
                {row.version > 1 && <History row={row} options={options} />}
                {!editing && (
                  <div className="profile-actions">
                    <button className="btn btn-secondary btn-sm profile-edit" onClick={() => setEditing(row)}>
                      {t("refs.correct")}
                    </button>
                    <button
                      className="btn btn-secondary btn-sm profile-remove"
                      onClick={() => setTarget(row)}
                    >
                      {t("profiles.remove")}
                    </button>
                  </div>
                )}
              </>
            )}
          </article>
        ))}
      <ConfirmModal
        open={!!target}
        title={t("profiles.remove")}
        message={t("profiles.confirm")}
        confirmLabel={t("profiles.remove")}
        cancelLabel={t("refs.cancel")}
        onCancel={() => setTarget(undefined)}
        onConfirm={remove}
      />
    </section>
  );
}
