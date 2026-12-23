import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

export default function SeedDecision({ stock, value, onChange }: {
  stock: number;
  value: boolean | undefined;
  onChange: (choice: boolean) => void;
}) {
  const { t } = useTranslation();
  if (stock < 1) return (
    <p className="alert alert-error">
      {t("wizard.empty")} <Link to="/seeds">{t("wizard.manage")}</Link>
    </p>
  );
  return (
    <fieldset className="seed-decision">
      <legend>{t("wizard.question")}</legend>
      {[true, false].map(choice => (
        <label key={String(choice)}>
          <input type="radio" name="deduct_seed" checked={value === choice}
            onChange={() => onChange(choice)} required />
          {choice ? t("wizard.deduct", { stock, left: stock - 1 }) : t("wizard.manual", { stock })}
        </label>
      ))}
      <small>{t("wizard.batch")}</small>
    </fieldset>
  );
}
