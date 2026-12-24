import { api } from "./client";
export const effects = ["calming", "sleep", "sedation", "anxiety", "inflammation", "nociception"];
export const studies = ["controlled_human", "observational", "animal", "in_vitro", "unclear"];
export const materials = ["isolate", "defined_combination", "essential_oil", "extract", "cannabis_flower"];
export const directions = ["supports", "null", "opposes", "mixed", "unclear"];
interface Description {
  population: string;
  endpoint: string;
  summary: string;
  limitations: string;
}
export interface Study extends Description {
  id?: string;
  title?: string;
  source_title?: string;
  source_version?: number;
  catalog_version?: string;
  reviewed_at?: string;
  url: string;
  locator: string;
  translation: Description | null;
  secondary: boolean;
  context_only: boolean;
  effect: string;
  study_type: string;
  material: string;
  direction: string;
}
export interface Preview {
  version: string;
  items: Study[];
}
interface Reason {
  source_id: string;
  source_version: number;
  source_title: string;
  source_kind: string;
  scope: string;
  assertion_version?: number;
  statement?: string;
  locator?: string;
  polarity?: string;
  profile_version?: number;
  sample_ref?: string;
  compound_id?: string;
  name_de?: string;
  name_en?: string;
  result_state?: string;
  evidence: Study[];
}
export interface Hit {
  strain_id: string;
  name: string;
  reasons: Reason[];
}
export interface Result {
  needs_clarification: boolean;
  negated: boolean;
  candidates: string[];
  effect: string | null;
  insufficient_data: boolean;
  total_documented: number;
  total_exploratory: number;
  documented_claim_matches: Hit[];
  exploratory_compound_matches: Hit[];
  skip: number;
  limit: number;
}
export const explain = (params: URLSearchParams) => api.get<Result>("/search/explain?" + params);
