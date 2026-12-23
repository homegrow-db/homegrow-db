import { useEffect, useState } from "react";
import { getStrains } from "../api/strains";
import type { Strain } from "../types";

// Resolve names even when a batch or grow refers to a strain beyond page one.
export function useStrainOptions(onError: (message: string) => void) {
  const [strains, setStrains] = useState<Strain[]>([]);
  useEffect(() => {
    let cancelled = false;
    async function load() {
      const rows: Strain[] = [];
      while (!cancelled) {
        const page = await getStrains(rows.length, 500);
        rows.push(...page.items);
        if (!page.items.length || rows.length >= page.total) break;
      }
      if (!cancelled) setStrains(rows);
    }
    load().catch(error => { if (!cancelled) onError(error.message); });
    return () => { cancelled = true; };
  }, [onError]);
  return strains;
}
