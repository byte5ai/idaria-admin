import { agentNodeId, type CanvasEdgeSpec } from "./canvas-model";
import type { OrgViewGraph } from "./canvas-org-model";

/** A line between two agents: who may ask whom, and who leads whom. */
export function isPeerEdge(edge: CanvasEdgeSpec): boolean {
  return edge.data.kind === "consultation" || edge.data.kind === "team";
}

/** Everything a set of cards reaches downstream, following the lines. */
function downstreamOf(
  start: string,
  edges: readonly CanvasEdgeSpec[],
): Set<string> {
  const reached = new Set<string>([start]);
  let frontier = [start];
  while (frontier.length > 0) {
    const next = edges
      .filter((edge) => frontier.includes(edge.source))
      .map((edge) => edge.target)
      .filter((id) => !reached.has(id));
    for (const id of next) reached.add(id);
    frontier = [...new Set(next)];
  }
  return reached;
}

/**
 * The org chart as it is shown. Without a focus: only the agents and the
 * lines between them. With one: also everything that reaches that agent and
 * everything it reaches; the other agents stay, taken back (`muted`), unless
 * a line links them to the focused one.
 */
export function focusOrgView(
  view: OrgViewGraph,
  focusSlug: string | null,
): OrgViewGraph {
  const agents = view.nodes.filter((node) => node.type === "agent");
  const peers = view.edges.filter(isPeerEdge);
  const focusId = focusSlug === null ? null : agentNodeId(focusSlug);
  if (focusId === null || !agents.some((node) => node.id === focusId)) {
    return { nodes: agents, edges: peers };
  }

  const agentIds = new Set(agents.map((node) => node.id));
  const streams = view.edges.filter((edge) => !isPeerEdge(edge));
  // What the agent reaches: its systems and what those reach outside.
  const below = downstreamOf(
    focusId,
    streams.filter((edge) => !agentIds.has(edge.target)),
  );
  // What reaches the agent: its channels, triggers and routines.
  const above = new Set(
    streams
      .filter((edge) => edge.target === focusId)
      .map((edge) => edge.source),
  );
  const shown = new Set([...below, ...above]);
  const ownStreams = streams.filter(
    (edge) =>
      (edge.target === focusId && above.has(edge.source)) ||
      (below.has(edge.source) && below.has(edge.target)),
  );

  const ownPeers = peers.filter(
    (edge) => edge.source === focusId || edge.target === focusId,
  );
  const related = new Set(
    ownPeers.flatMap((edge) => [edge.source, edge.target]),
  );
  const muted = new Set([
    ...agents
      .filter((node) => node.id !== focusId && !related.has(node.id))
      .map((node) => node.id),
    ...peers.filter((edge) => !ownPeers.includes(edge)).map((edge) => edge.id),
  ]);

  return {
    nodes: view.nodes.filter(
      (node) => node.type === "agent" || shown.has(node.id),
    ),
    edges: [...ownStreams, ...peers],
    muted,
    focus: focusId,
  };
}
