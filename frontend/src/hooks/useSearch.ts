import { useEffect, useState } from "react";

export function useSearch() {
  const [value, setValue] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (value === search) return;
    const timer = setTimeout(() => setSearch(value), 300);
    return () => clearTimeout(timer);
  }, [value, search]);

  function onChange(next: string) {
    setValue(next);
    if (!next) setSearch("");
  }

  return { search, input: { value, onChange, onSubmit: () => setSearch(value) } };
}
