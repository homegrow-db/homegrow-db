import { api } from "./client";
import { compounds, type Compound } from "./compounds";
import { references, type Source } from "./sources";

export const scopes = ["strain_reference", "sample", "material_lot"] as const;
export const states = [
  "reported_present",
  "quantified",
  "detected_below_loq",
  "not_detected",
  "not_tested",
  "unknown",
  "invalid",
] as const;
export const units = ["%", "mg/g", "mg/kg", "µg/g", "ppm", "mg/ml"] as const;
export const bases = ["dry_mass", "fresh_mass", "as_received", "volume", "unknown"] as const;
export type Scope = (typeof scopes)[number];
export type State = (typeof states)[number];
export interface Finding {
  compound_id: string | null;
  analyte: string | null;
  result_state: State;
  value: string | null;
  unit: (typeof units)[number] | null;
  lod: string | null;
  loq: string | null;
  original_result: string | null;
}
export interface ProfileData {
  scope: Scope;
  source_id: string;
  source_version: number;
  sample_ref: string | null;
  lot_ref: string | null;
  original_label: string | null;
  profile_date: string | null;
  laboratory: string | null;
  method: string | null;
  report_id: string | null;
  matrix: string | null;
  basis: (typeof bases)[number] | null;
  context: string | null;
  values: Finding[];
}
export interface Profile extends ProfileData {
  id: string;
  strain_id: string;
  version: number;
  source_title: string;
  source_kind: Source["source_type"];
  created_at: string;
  removed: boolean;
}
export interface Options {
  sources: Source[];
  catalog: Compound[];
}
const path = (strain: string) => "/strains/" + strain + "/chemical-profiles";
export const profiles = {
  async options(): Promise<Options> {
    const sources: Source[] = [];
    for (;;) {
      const page = await references.search("", sources.length);
      sources.push(...page.items);
      if (!page.items.length || sources.length >= page.total) break;
    }
    return { sources: sources.filter(s => !s.withdrawn_at), catalog: (await compounds.list("", "", "", "")).items };
  },
  list: (id: string) => api.get<Profile[]>(path(id)),
  history: (p: Profile) => api.get<Profile[]>(path(p.strain_id) + "/" + p.id + "/history"),
  save: (id: string, data: ProfileData, p?: Profile) =>
    p
      ? api.put<Profile>(path(id) + "/" + p.id, { ...data, expected_version: p.version })
      : api.post<Profile>(path(id), data),
  remove: (p: Profile) => api.delete<void>(path(p.strain_id) + "/" + p.id + "?expected_version=" + p.version),
};
