import { useTranslation } from "react-i18next";
import { journalWeek } from "../utils/journalDate";

export default function JournalDate({ start, value, onChange, legacyWeek }: {
  start: string;
  value: string;
  onChange: (date: string) => void;
  legacyWeek?: number;
}) {
  const { t } = useTranslation();
  const week = journalWeek(start, value);
  return (
    <div className="form-row">
      <label>
        <span className="label">{t("grows.entry_date")}</span>
        <input className="input" type="date" min={start} required={!legacyWeek}
          value={value} onChange={e => onChange(e.target.value)} />
      </label>
      <small aria-live="polite">
        {week ? t("grows.week_number", { number: week })
          : value ? t("grows.before_start")
          : legacyWeek ? t("grows.legacy_week", { number: legacyWeek }) : t("grows.choose_date")}
      </small>
    </div>
  );
}
