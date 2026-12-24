import cytoscape, { type Core } from "cytoscape";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Maximize2, Minus, Plus, RotateCcw } from "lucide-react";
import type { GraphNode, GraphEdge } from "../api/provenance";

function positions(nodes: GraphNode[], edges: GraphEdge[]) {
  const ranks = new Map(nodes.map((n) => [n.id, 0]));
  const incoming = new Map(nodes.map((n) => [n.id, 0]));
  const children = new Map(nodes.map((n) => [n.id, [] as string[]]));
  for (const e of edges) {
    children.get(e.parent)!.push(e.child);
    incoming.set(e.child, incoming.get(e.child)! + 1);
  }
  const queue = nodes.map((n) => n.id).filter((k) => !incoming.get(k));
  for (const k of queue) {
    for (const child of children.get(k)!) {
      ranks.set(child, Math.max(ranks.get(child)!, ranks.get(k)! + 1));
      incoming.set(child, incoming.get(child)! - 1);
      if (!incoming.get(child)) queue.push(child);
    }
  }
  const levels = new Map<number, string[]>();
  for (const [id, level] of ranks) {
    if (!levels.has(level)) levels.set(level, []);
    levels.get(level)!.push(id);
  }
  const result = new Map<string, { x: number; y: number }>();
  for (const [level, ids] of levels) {
    ids.forEach((id, i) => result.set(id, { x: (i - (ids.length - 1) / 2) * 185, y: level * 155 }));
  }
  return result;
}
interface Props {
  nodes: GraphNode[];
  edges: GraphEdge[];
  root: string;
  network: boolean;
  onNode: (id: string) => void;
  onEdge: (e: GraphEdge) => void;
}
export default function ProvenanceGraph({ nodes, edges, root, network, onNode, onEdge }: Props) {
  const { t } = useTranslation();
  const container = useRef<HTMLDivElement>(null);
  const graph = useRef<Core | null>(null);
  useEffect(() => {
    const coords = positions(nodes, edges);
    const cy = cytoscape({
      container: container.current!,
      elements: [
        ...nodes.map((n) => ({
          data: {
            id: n.id,
            label:
              (n.name ?? t("origin.unknown")).slice(0, 35) +
              "\n" +
              (n.kind === "external" ? t("origin.external") + " · " : "") +
              n.id.replace("slot-", "").slice(0, 8),
          },
          position: coords.get(n.id),
          classes: n.id === root ? "root" : n.kind,
        })),
        ...edges.map((e) => ({
          data: {
            id: e.id,
            source: e.parent,
            target: e.child,
            label: e.status === "disputed" ? "!" : e.status === "reviewed" ? "✓" : "?",
          },
          classes: e.status,
        })),
      ],
      style: [
        {
          selector: "node",
          style: {
            shape: "round-rectangle",
            "background-color": "#e0efe5",
            "border-width": 1.5,
            "border-color": "#518669",
            width: 150,
            height: 74,
            label: "data(label)",
            color: "#153c2b",
            "font-size": 13,
            "font-weight": 600,
            "text-valign": "center",
            "text-wrap": "wrap",
            "text-max-width": "136px",
            "text-overflow-wrap": "anywhere",
          },
        },
        { selector: ".root", style: { "background-color": "#195638", color: "#fff", "border-width": 3 } },
        {
          selector: ".external",
          style: { "background-color": "#e2edfb", "border-color": "#537599", color: "#244a70" },
        },
        {
          selector: ".unknown",
          style: {
            "background-color": "#f5f5f8",
            "border-style": "dashed",
            "border-color": "#79798d",
            color: "#464659",
          },
        },
        {
          selector: "edge",
          style: {
            "curve-style": "bezier",
            "text-events": "yes",
            "target-arrow-shape": "triangle",
            "line-color": "#57856b",
            "target-arrow-color": "#57856b",
            width: 2.5,
            "arrow-scale": 1.25,
            label: "data(label)",
            "font-size": 15,
            "font-weight": 700,
            "text-background-color": "#fff",
            "text-background-opacity": 1,
            "text-background-padding": "4px",
            color: "#264635",
          },
        },
        { selector: ".unreviewed", style: { "line-style": "dashed" } },
        {
          selector: ".disputed",
          style: {
            "line-style": "dotted",
            "line-color": "#b95820",
            "target-arrow-color": "#b95820",
            color: "#a34114",
          },
        },
        {
          selector: ":selected",
          style: { "overlay-color": "#428ac3", "overlay-opacity": 0.18, "overlay-padding": 8 },
        },
      ],
      layout: { name: "preset", fit: false },
      boxSelectionEnabled: false,
      minZoom: 0.003,
      maxZoom: 3,
    });
    graph.current = cy;
    const byId = new Map(edges.map((e) => [e.id, e]));
    cy.on("tap", "edge", (evt) => onEdge(byId.get(evt.target.id())!));
    cy.on("tap", "node", (evt) => onNode(evt.target.id()));
    const observer = new ResizeObserver(() => {
      cy.resize();
      cy.fit(undefined, 32);
      if (cy.zoom() > 1.3) {
        cy.zoom(1.3);
        cy.center();
      }
    });
    observer.observe(container.current!);
    if (network)
      cy.layout({
        name: "cose",
        animate: false,
        randomize: false,
        nodeDimensionsIncludeLabels: true,
        idealEdgeLength: () => 125,
        numIter: 350,
        padding: 32,
      }).run();
    return () => {
      observer.disconnect();
      cy.destroy();
      graph.current = null;
    };
  }, [nodes, edges, root, network, onNode, onEdge, t]);
  function zoom(factor: number) {
    const cy = graph.current;
    if (cy)
      cy.zoom({ level: cy.zoom() * factor, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
  }
  return (
    <div className="lineage-frame">
      <div ref={container} className="lineage-canvas" role="img" aria-label={t("graph.canvas")} />
      <div className="lineage-tools">
        {(
          [
            [Plus, "plus", () => zoom(1.3)],
            [Minus, "minus", () => zoom(1 / 1.3)],
            [Maximize2, "fit", () => graph.current?.fit(undefined, 32)],
            [
              RotateCcw,
              "reset",
              () => {
                const cy = graph.current;
                if (!cy) return;
                const coords = positions(nodes, edges);
                cy.nodes().positions((node) => coords.get(node.id())!);
                cy.layout(
                  network
                    ? { name: "cose", animate: false, idealEdgeLength: () => 125, numIter: 350, padding: 32 }
                    : { name: "preset", padding: 32 },
                ).run();
              },
            ],
          ] as const
        ).map(([Icon, key, action]) => {
          return (
            <button
              key={key}
              className="btn btn-secondary btn-sm"
              aria-label={t("graph." + key)}
              title={t("graph." + key)}
              onClick={action}
            >
              <Icon size={16} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
