import { api } from "./client";
import type { PaginatedResponse } from "../types";

export const kinds = ["literature", "manufacturer", "lab_report", "user_assertion", "other"] as const;
interface Revision {
  id: string;
  version: number;
  created_at: string;
}
export interface Source extends Revision {
  withdrawn_at: string | null;
  title: string;
  source_type: (typeof kinds)[number];
  visibility: "private" | "public";
  url: string | null;
  document_ref: string | null;
  locator: string | null;
  notes: string | null;
  retrieved_at: string | null;
}
export interface Statement extends Revision {
  source_id: string;
  source_title: string;
  source_version: number;
  effect: string | null;
  polarity: string | null;
  raw_statement: string;
  locator: string | null;
  review_status: "unreviewed";
}
export type SourceInput = Omit<Source, keyof Revision | "withdrawn_at">;

export const references = {
  search: (q: string, skip: number) =>
    api.get<PaginatedResponse<Source>>(`/sources?q=${encodeURIComponent(q)}&skip=${skip}&limit=20`),
  history: (id: string) => api.get<Source[]>(`/sources/${id}/history`),
  save: (data: SourceInput, source?: Source) => {
    if (!source) return api.post<Source>("/sources", data);
    const { visibility, ...fields } = data;
    if (visibility !== source.visibility) throw new Error("Visibility is immutable");
    return api.patch<Source>(`/sources/${source.id}`, { ...fields, expected_version: source.version });
  },
  statements: async (sourceId?: string, activeOnly = false) => {
    const items: Statement[] = [];
    const params = new URLSearchParams({ limit: "500" });
    if (activeOnly) params.set("active_only", "true");
    if (sourceId) params.set("source_id", sourceId);
    for (;;) {
      params.set("skip", String(items.length));
      const page = await api.get<PaginatedResponse<Statement>>(`/assertions?${params}`);
      items.push(...page.items);
      if (!page.items.length || items.length >= page.total) return items;
    }
  },
  versions: (id: string) => api.get<Statement[]>(`/assertions/${id}/history`),
  saveStatement: (
    source: Source,
    raw_statement: string,
    locator: string | null,
    current?: Statement,
    update = false,
    effect: string | null = null,
    polarity: string | null = null,
  ) => {
    const fields = {
      effect,
      polarity,
      raw_statement,
      locator,
      source_version: current && !update ? current.source_version : source.version,
    };
    return current
      ? api.patch<Statement>(`/assertions/${current.id}`, { ...fields, expected_version: current.version })
      : api.post<Statement>("/assertions", { ...fields, source_id: source.id });
  },
  linked: (id: string) => api.get<Statement[]>(`/strains/${id}/assertions`),
  link: (id: string, assertion_id: string) =>
    api.post<Statement>(`/strains/${id}/assertions`, { assertion_id }),
  unlink: (id: string, key: string) => api.delete<void>(`/strains/${id}/assertions/${key}`),
};
