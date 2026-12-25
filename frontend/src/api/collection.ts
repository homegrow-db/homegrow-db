import { api } from "./client";
import { references, type Source } from "./sources";
import type { Seed, Grow } from "../types";

export type Kind = "accession" | "lot" | "specimen";
export interface Entry {
  id: string;
  source_id: string | null;
  source_title: string | null;
  source_version: number | null;
  source_withdrawn: boolean;
  notes: string | null;
  created_at: string;
  archived_at: string | null;
  archive_reason: string | null;
}
export interface Item extends Entry {
  label: string;
  kind: Kind;
  parent_id: string | null;
  seed_id: string | null;
  grow_id: string | null;
  acquired: string | null;
}
export interface Observation extends Entry {
  target_id: string;
  trait: string;
  value_type: string;
  value: string | null;
  unit: string | null;
  vocabulary: string[] | null;
  observed: string | null;
  observer: string | null;
  method: string;
  basis: string;
}
export interface Inventory {
  objects: Item[];
  observations: Observation[];
}
export interface Links {
  seeds: Pick<Seed, "id" | "source" | "purchase_date" | "quantity">[];
  grows: Pick<Grow, "id" | "name" | "start_date">[];
}
export function collection(sid: string) {
  const path = "/strains/" + sid + "/collection";
  return {
    specimens: (growId: string) =>
      api.get<Pick<Item, "id" | "label">[]>(path + "/grows/" + growId + "/specimens"),
    read: () => api.get<Inventory>(path),
    links: () => api.get<Links>(path + "/links"),
    add: (data: object) => api.post<Item>(path, data),
    observe: (data: object) => api.post<Observation>(path + "/observations", data),
    archive: (id: string, reason: string, observation: boolean) =>
      api.post<Inventory>(path + (observation ? "/observations/" : "/") + id + "/archive", { reason }),
  };
}
export async function activeSources() {
  const rows: Source[] = [];
  for (;;) {
    const page = await references.search("", rows.length);
    rows.push(...page.items);
    if (!page.items.length || rows.length >= page.total) return rows.filter((s) => !s.withdrawn_at);
  }
}
