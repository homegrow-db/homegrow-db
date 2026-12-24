import { api } from "./client";
import type { PaginatedResponse } from "../types";

export const classes = [
  "monoterpene",
  "sesquiterpene",
  "monoterpenoid",
  "sesquiterpenoid",
  "diterpenoid",
] as const;
export const identities = ["isomer", "partial", "mixture", "unspecified"] as const;
export interface Compound {
  id: string;
  slug: string;
  entry: string;
  catalog_version: string;
  name_de: string;
  name_en: string;
  chemical_class: (typeof classes)[number];
  subclass: "alcohol" | "ether" | "oxide" | null;
  specificity: (typeof identities)[number];
  parent_compound_id: string | null;
  aliases: { name: string; language: "de" | "en" | "und"; conflict: boolean }[];
  cas: string | null;
  pubchem_cid: number | null;
  inchikey: string | null;
}
export interface Citation {
  id: string | null;
  title: string;
  version: number | null;
  url: string;
}
export interface CompoundDetail extends Compound {
  reference: Citation;
  aroma: {
    term: string;
    scope: "compound" | "pinene" | "limonene" | "beta_caryophyllene";
    reference: Citation;
  } | null;
}
export interface Review {
  version: string;
  items: CompoundDetail[];
}
export const compounds = {
  list: (search: string, chemicalClass: string, identity: string, family: string) => {
    const params = new URLSearchParams({ search });
    if (chemicalClass) params.set("chemical_class", chemicalClass);
    if (identity) params.set("specificity", identity);
    if (family) params.set("family_id", family);
    return api.get<PaginatedResponse<Compound>>("/compounds?" + params);
  },
  detail: (id: string) => api.get<CompoundDetail>("/compounds/" + id),
  review: () => api.get<Review>("/compounds/review"),
  approve: (version: string) => api.post<void>("/compounds/import", { version }),
};
