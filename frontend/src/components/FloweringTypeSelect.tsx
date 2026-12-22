import { useTranslation } from "react-i18next";
import type { Strain } from "../types";

type FloweringType = Strain["flowering_type"];

export default function FloweringTypeSelect({ value, onChange }: {
  value: FloweringType;
  onChange: (value: FloweringType) => void;
}) {
  const { t } = useTranslation();
  return (
    <select className="input" aria-label={t("strains.flowering_type")} value={value ?? ""}
      onChange={e => onChange((e.target.value || null) as FloweringType)}>
      <option value="">{t("strains.unspecified_type")}</option>
      <option>Autoflower</option>
      <option>Photoperiod</option>
    </select>
  );
}
