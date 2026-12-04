import { flowNodes } from "./canvas-columns-flow";
import {
  type CanvasFolds,
  type CanvasViewGraph,
  foldCanvas,
} from "./canvas-fold";
import type { CanvasGraph, Point } from "./canvas-model";
import type { CanvasLayout, CanvasNode, HeadingColumn } from "./canvas-nodes";
import { focusOrgView } from "./canvas-org-focus";
import { layoutOrgChart, type OrgRow } from "./canvas-org-layout";
import {
  buildOrgView,
  type OrgSources,
  type OrgViewGraph,
} from "./canvas-org-model";

/** The heading of the agents' row carries „add agent“. */
const ROW_COLUMN: Record<OrgRow, HeadingColumn> = {
  entries: "channels",
  agents: "agents",
  systems: "systems",
  externals: "externals",
};

/** A card taken back while another agent is in focus. */
const MUTED_NODE = "opacity-[.4] transition-opacity duration-200 ease-light";

/**
 * The org chart's nodes as React Flow holds them. Its layout is computed,
 * never arranged by hand: the structure is the point, and the same instance always
 * draws the same chart.
 */
export function orgFlowNodes(
  view: OrgViewGraph,
  current: readonly CanvasNode[],
  expanded: ReadonlySet<string>,
): CanvasNode[] {
  const { positions, headings: placedHeadings } = layoutOrgChart(
    view,
    expanded,
  );
  const previous = new Map(current.map((node) => [node.id, node]));
  const headings = placedHeadings.map(({ row, position }) => {
    const id = `heading:org:${row}`;
    return {
      ...previous.get(id),
      id,
      type: "heading",
      data: { column: ROW_COLUMN[row], row },
      position,
      draggable: false,
      selectable: false,
      focusable: false,
    } as CanvasNode;
  });
  const placed = view.nodes.map((spec) => {
    const before = previous.get(spec.id);
    return {
      ...before,
      id: spec.id,
      type: spec.type,
      data: spec.data,
      position: positions.get(spec.id) ?? { x: 0, y: 0 },
      // An agent's card can be dropped on another to join its team; it
      // springs back, the chart is never arranged by hand.
      draggable: spec.type === "agent",
      className: view.muted?.has(spec.id) ? MUTED_NODE : undefined,
      ...(spec.type === "stack" ||
      spec.type === "external" ||
      spec.type === "entry"
        ? { selectable: false, focusable: false }
        : {}),
    } as CanvasNode;
  });
  return [...headings, ...placed];
}

/** What the canvas draws, in the layout it is drawn in. */
export type Drawing =
  | { layout: "org"; graph: OrgViewGraph }
  | { layout: "columns"; graph: CanvasViewGraph };

/** `?view=connections` keeps the columns; the org chart is the default. */
export function layoutOf(view: string | null): CanvasLayout {
  return view === "connections" ? "columns" : "org";
}

export function drawingOf(
  layout: CanvasLayout,
  graph: CanvasGraph,
  folds: CanvasFolds,
  revealed: ReadonlySet<string>,
  sources: OrgSources,
  focus: string | null = null,
): Drawing {
  if (layout !== "org") {
    return { layout, graph: foldCanvas(graph, folds, revealed) };
  }
  // The agent in focus shows all of its systems: nothing of it stays folded.
  const systems =
    focus === null ? folds.systems : new Set([...folds.systems, focus]);
  return {
    layout,
    graph: focusOrgView(buildOrgView(graph, systems, revealed, sources), focus),
  };
}

/** The drawing's nodes as React Flow holds them; only columns can be moved. */
export function nodesOf(
  drawing: Drawing,
  current: readonly CanvasNode[],
  moved: ReadonlyMap<string, Point>,
  expanded: ReadonlySet<string>,
): CanvasNode[] {
  return drawing.layout === "org"
    ? orgFlowNodes(drawing.graph, current, expanded)
    : flowNodes(drawing.graph, current, moved, expanded);
}
