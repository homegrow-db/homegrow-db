import { LayoutGrid, List } from "lucide-react";
import { useTranslation } from "react-i18next";

export type View = "list" | "grid";

export default function ViewToggle({ view, onChange }: { view: View; onChange: (view: View) => void }) {
  const { t } = useTranslation();
  return (
    <div className="view-toggle">
      {(["list", "grid"] as const).map(mode => {
        const Icon = mode === "grid" ? LayoutGrid : List;
        const label = t(`grows.${mode}_view`);
        return (
          <button type="button" key={mode} className={view === mode ? "active" : ""}
            aria-pressed={view === mode} aria-label={label} title={label} onClick={() => onChange(mode)}>
            <Icon size={18} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
