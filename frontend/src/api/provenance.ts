import { api } from "./client";
import { getStrains } from "./strains";
import { references, type Statement } from "./sources";
import type { Strain } from "../types";

export interface Parent {
  strain_id: string | null;
  external: string | null;
  role: string | null;
}
export interface Claim {
  assertion_id: string;
  assertion_version: number;
  hypothesis: string;
  period: string | null;
  comment: string | null;
  parents: Parent[];
}
interface Review {
  decision: string;
  scope: string;
  reason: string;
  expected_version: number;
}
export interface Origin extends Claim {
  id: string;
  created_at: string;
  reviews: (Review & { created_at: string })[];
  statement: Statement;
  source_withdrawn: boolean;
  source_kind: string;
}
export async function options() {
  const strains: Strain[] = [];
  for (;;) {
    const page = await getStrains(strains.length, 500);
    strains.push(...page.items);
    if (!page.items.length || strains.length >= page.total) break;
  }
  return { strains, statements: await references.statements(undefined, true) };
}
export const provenance = (id: string) => {
  const path = "/strains/" + id + "/provenance";
  return {
    list: (skip: number) => api.get<Origin[]>(path + "?limit=50&skip=" + skip),
    create: (claim: Claim) => api.post<Origin>(path, claim),
    review: (key: string, data: Review) => api.post<Origin>(path + "/" + key + "/review", data),
  };
};

export interface GraphNode {
  id: string;
  name: string | null;
  kind: "strain" | "unknown" | "external";
}
export interface GraphEdge {
  id: string;
  parent: string;
  child: string;
  origin_id: string;
  role: string | null;
  source_id: string;
  source_title: string;
  source_kind: string;
  status: "reviewed" | "disputed" | "unreviewed";
}
export interface GraphPage {
  hypotheses: string[];
  hypothesis: string | null;
  nodes: GraphNode[];
  edges: GraphEdge[];
  truncated: boolean;
  boundary: boolean;
  capped: boolean;
  next_cursor: number | null;
}
export function graphPage(root: string, hypothesis: string, depth: number, cursor = 0) {
  const params = new URLSearchParams({ depth: String(depth), cursor: String(cursor) });
  if (hypothesis) params.set("hypothesis", hypothesis);
  return api.get<GraphPage>("/strains/" + root + "/provenance/graph?" + params);
}
export function originDetail(edge: GraphEdge) {
  return api.get<Origin>("/strains/" + edge.child + "/provenance/details/" + edge.origin_id);
}
