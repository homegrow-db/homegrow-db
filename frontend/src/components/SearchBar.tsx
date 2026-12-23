import { Search, X } from "lucide-react";
import { useTranslation } from "react-i18next";

type Props = {
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onFocus?: () => void;
  loading?: boolean;
};

export default function SearchBar({ placeholder, value, onChange, onSubmit, onFocus, loading }: Props) {
  const { t } = useTranslation();
  return (
    <form className="search-bar" role="search" onSubmit={event => {
      event.preventDefault();
      onSubmit();
    }}>
      <Search className="search-bar-icon" size={19} aria-hidden="true" />
      <input className="input" type="text" inputMode="search" autoComplete="off"
        placeholder={placeholder} aria-label={placeholder} value={value}
        onChange={event => onChange(event.target.value)} onFocus={onFocus} />
      {value && (
        <button type="button" className="search-bar-clear" aria-label={t("common.clear_search")}
          onClick={event => {
            event.currentTarget.form?.querySelector("input")?.focus();
            onChange("");
          }}>
          <X size={19} aria-hidden="true" />
        </button>
      )}
      {loading && <span className="search-bar-spinner" />}
    </form>
  );
}
