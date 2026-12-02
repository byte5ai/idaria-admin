import {
  AGENT_GAP,
  AGENT_IN,
  AGENT_OUT,
  agentNodeId,
  type CanvasEdgeSpec,
  type CanvasGraph,
  type CanvasNodeSpec,
  CARD_HEIGHT,
  CHANNEL_HEAD,
  COLUMN_TOP,
  COLUMN_X,
  NODE_GAP,
  nodeHeight,
  type Point,
} from "./canvas-model";

export type StackSide = "channels" | "systems";

/** Group of the cards no agent is linked to. */
export const UNLINKED = "";

/** Names a folded stack shows before „+n“. */
export const STACK_PREVIEW = 2;

export const STACK_HEIGHT = 60;
export const EXTERNAL_X = 1050;
/** Handles of the line from a system to what it reaches outside. */
export const EXTERNAL_OUT = "external-out";
export const EXTERNAL_IN = "external-in";

export type StackData = {
  side: StackSide;
  /** Slug of the agent the cards belong to; `null` = linked to nobody. */
  agentSlug: string | null;
  agentName: string | null;
  count: number;
  open: boolean;
  /** The first names, for a stack that is closed. */
  names: string[];
};

export type ExternalData = {
  host: string;
  /** Read from the host: nobody maintains it. */
  name: string;
  /** `null` for a pattern such as `*.example.com`. */
  url: string | null;
  /** Names of the systems that reach it. */
  via: string[];
};

export type StackNodeSpec = { id: string; type: "stack"; data: StackData };
export type ExternalNodeSpec = {
  id: string;
  type: "external";
  data: ExternalData;
};
export type ViewNodeSpec = CanvasNodeSpec | StackNodeSpec | ExternalNodeSpec;

export type CanvasViewGraph = {
  nodes: ViewNodeSpec[];
  edges: CanvasEdgeSpec[];
};

/** The groups that are open, per column, by agent slug (or `UNLINKED`). */
export type CanvasFolds = Record<StackSide, ReadonlySet<string>>;

export const NO_FOLDS_OPEN: CanvasFolds = {
  channels: new Set(),
  systems: new Set(),
};

const NOTHING_REVEALED: ReadonlySet<string> = new Set();

export const stackNodeId = (side: StackSide, key: string) =>
  `stack:${side}:${key}`;
export const externalNodeId = (host: string) => `external:${host}`;

const SIDE_OF: Partial<Record<CanvasEdgeSpec["data"]["kind"], StackSide>> = {
  binding: "channels",
  routing: "channels",
  grant: "systems",
  mcp: "systems",
};

const SECOND_LEVEL = new Set(["co", "com", "org", "net", "gov", "ac"]);

/**
 * A name for a host nobody named: the label of its registrable domain,
 * `byte5.atlassian.net` → „Atlassian“. A guess from the host, never a claim.
 */
export function externalName(host: string): string {
  const bare = host.replace(/^\*\./, "").replace(/:\d+$/, "");
  const labels = bare.split(".").filter(Boolean);
  if (labels.length < 2 || /^\d+$/.test(labels[labels.length - 1] ?? "")) {
    return bare;
  }
  const tld = labels.length - 1;
  const second =
    labels.length > 2 && SECOND_LEVEL.has(labels[tld - 1] ?? "")
      ? tld - 2
      : tld - 1;
  const own = labels[second] ?? bare;
  return own.charAt(0).toUpperCase() + own.slice(1);
}

/** The address a person can open; a pattern has none. */
export function externalUrl(host: string): string | null {
  return host.includes("*") ? null : `https://${host}`;
}

function cardName(node: CanvasNodeSpec): string {
  if (node.type === "channel") return node.data.channelType;
  return node.data.name;
}

type Group = { key: string; agentName: string | null; cards: string[] };

/** Per column: which cards belong to which agent, in the agents' order. */
function groupsOf(graph: CanvasGraph, side: StackSide): Group[] {
  const cardType = side === "channels" ? "channel" : "system";
  const cards = graph.nodes.filter((node) => node.type === cardType);
  const order = new Map(cards.map((node, index) => [node.id, index]));
  const byAgent = new Map<string, Set<string>>();
  const linked = new Set<string>();
  for (const edge of graph.edges) {
    if (SIDE_OF[edge.data.kind] !== side) continue;
    const card = side === "channels" ? edge.source : edge.target;
    if (!order.has(card)) continue;
    const set = byAgent.get(edge.data.agentSlug) ?? new Set<string>();
    set.add(card);
    byAgent.set(edge.data.agentSlug, set);
    linked.add(card);
  }
  const sorted = (ids: Iterable<string>) =>
    [...ids].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
  const groups: Group[] = graph.nodes.flatMap((node) =>
    node.type === "agent" && byAgent.has(node.data.slug)
      ? [
          {
            key: node.data.slug,
            agentName: node.data.name,
            cards: sorted(byAgent.get(node.data.slug) ?? []),
          },
        ]
      : [],
  );
  const loose = cards.filter((node) => !linked.has(node.id));
  if (loose.length > 0) {
    groups.push({
      key: UNLINKED,
      agentName: null,
      cards: loose.map((node) => node.id),
    });
  }
  return groups;
}

/**
 * The canvas as it is drawn. Channels and systems stand folded per agent:
 * one stack with a count, until somebody opens it. A card several agents
 * share appears once, under the first open group that holds it. What a
 * visible system reaches outside follows in a fourth column.
 *
 * `revealed` names lines of the full graph that are drawn although their
 * group is folded: the card at their end stands under its closed stack for
 * as long as something travels there.
 */
export function foldCanvas(
  graph: CanvasGraph,
  folds: CanvasFolds,
  revealed: ReadonlySet<string> = NOTHING_REVEALED,
): CanvasViewGraph {
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const visible = new Set<string>();
  // Per folded group: the cards a revealed line ends at.
  const revealedCards = new Map<string, Set<string>>();
  for (const edge of graph.edges) {
    const side = SIDE_OF[edge.data.kind];
    if (side === undefined || !revealed.has(edge.id)) continue;
    const key = stackNodeId(side, edge.data.agentSlug);
    const cards = revealedCards.get(key) ?? new Set<string>();
    cards.add(side === "channels" ? edge.source : edge.target);
    revealedCards.set(key, cards);
  }
  const column = (side: StackSide): ViewNodeSpec[] => {
    const nodes: ViewNodeSpec[] = [];
    for (const group of groupsOf(graph, side)) {
      const open = folds[side].has(group.key);
      nodes.push({
        id: stackNodeId(side, group.key),
        type: "stack",
        data: {
          side,
          agentSlug: group.key === UNLINKED ? null : group.key,
          agentName: group.agentName,
          count: group.cards.length,
          open,
          names: group.cards.slice(0, STACK_PREVIEW).flatMap((id) => {
            const node = byId.get(id);
            return node ? [cardName(node)] : [];
          }),
        },
      });
      const shown = open
        ? group.cards
        : group.cards.filter((id) =>
            revealedCards.get(stackNodeId(side, group.key))?.has(id),
          );
      for (const id of shown) {
        const node = byId.get(id);
        if (!node || visible.has(id)) continue;
        visible.add(id);
        nodes.push(node);
      }
    }
    return nodes;
  };
  const channels = column("channels");
  const systems = column("systems");
  const agents = graph.nodes.filter((node) => node.type === "agent");

  const edges: CanvasEdgeSpec[] = graph.edges.filter((edge) => {
    const side = SIDE_OF[edge.data.kind];
    return (
      side === undefined ||
      folds[side].has(edge.data.agentSlug) ||
      revealed.has(edge.id)
    );
  });
  for (const node of [...channels, ...systems]) {
    if (node.type !== "stack" || node.data.open) continue;
    const { side, agentSlug } = node.data;
    if (agentSlug === null) continue;
    const agent = agentNodeId(agentSlug);
    edges.push({
      id: `stack:${side}:${agentSlug}`,
      source: side === "channels" ? node.id : agent,
      sourceHandle: side === "channels" ? CHANNEL_HEAD : AGENT_OUT,
      target: side === "channels" ? agent : node.id,
      targetHandle: AGENT_IN,
      data: { kind: "stack", agentSlug, stackSide: side },
    });
  }

  const externals = new Map<string, ExternalData>();
  for (const node of systems) {
    if (node.type !== "system") continue;
    for (const host of node.data.hosts) {
      const known = externals.get(host) ?? {
        host,
        name: externalName(host),
        url: externalUrl(host),
        via: [],
      };
      known.via.push(node.data.name);
      externals.set(host, known);
      edges.push({
        id: `external:${node.id}:${host}`,
        source: node.id,
        sourceHandle: EXTERNAL_OUT,
        target: externalNodeId(host),
        targetHandle: EXTERNAL_IN,
        data: { kind: "external", agentSlug: "", systemRef: node.data.ref },
      });
    }
  }

  return {
    nodes: [
      ...channels,
      ...agents,
      ...systems,
      ...[...externals.values()].map((data) => ({
        id: externalNodeId(data.host),
        type: "external" as const,
        data,
      })),
    ],
    edges,
  };
}

/** A system that reaches nothing outside the instance: a built-in tool. */
function isInternal(node: CanvasNodeSpec): boolean {
  return node.type === "system" && node.data.hosts.length === 0;
}

/** How many systems reach no third-party system. */
export function countInternalSystems(graph: CanvasGraph): number {
  return graph.nodes.filter(isInternal).length;
}

/**
 * The graph without the systems that reach no third-party system, and
 * without their lines: what the canvas draws until somebody asks for all.
 */
export function withoutInternalSystems(graph: CanvasGraph): CanvasGraph {
  const hidden = new Set(graph.nodes.filter(isInternal).map((node) => node.id));
  if (hidden.size === 0) return graph;
  return {
    nodes: graph.nodes.filter((node) => !hidden.has(node.id)),
    edges: graph.edges.filter(
      (edge) => !hidden.has(edge.source) && !hidden.has(edge.target),
    ),
  };
}

/** How many systems of the full graph reach outside at all. */
export function countExternals(graph: CanvasGraph): number {
  const hosts = new Set<string>();
  for (const node of graph.nodes) {
    if (node.type === "system") node.data.hosts.forEach((h) => hosts.add(h));
  }
  return hosts.size;
}

/** Every group of both columns: what „open all“ opens. */
export function allFolds(graph: CanvasGraph): CanvasFolds {
  return {
    channels: new Set(groupsOf(graph, "channels").map((group) => group.key)),
    systems: new Set(groupsOf(graph, "systems").map((group) => group.key)),
  };
}

/**
 * Where every node of the view stands until somebody moves it. A stack
 * stands beside its agent as long as the column above leaves room.
 */
export function layoutFolded(
  nodes: readonly ViewNodeSpec[],
  expanded: ReadonlySet<string> = new Set(),
): Map<string, Point> {
  const positions = new Map<string, Point>();
  const agentY = new Map<string, number>();
  let y = COLUMN_TOP;
  for (const node of nodes) {
    if (node.type !== "agent") continue;
    positions.set(node.id, { x: COLUMN_X.agent, y });
    agentY.set(node.data.slug, y);
    y += CARD_HEIGHT + AGENT_GAP;
  }
  const next = {
    channel: COLUMN_TOP,
    system: COLUMN_TOP,
    external: COLUMN_TOP,
  };
  for (const node of nodes) {
    if (node.type === "agent") continue;
    if (node.type === "external") {
      positions.set(node.id, { x: EXTERNAL_X, y: next.external });
      next.external += CARD_HEIGHT + NODE_GAP;
      continue;
    }
    if (node.type === "stack") {
      const key = node.data.side === "channels" ? "channel" : "system";
      const beside =
        node.data.agentSlug === null
          ? undefined
          : agentY.get(node.data.agentSlug);
      const top = Math.max(
        next[key],
        beside === undefined ? 0 : beside + (CARD_HEIGHT - STACK_HEIGHT) / 2,
      );
      positions.set(node.id, { x: COLUMN_X[key], y: top });
      next[key] = top + STACK_HEIGHT + NODE_GAP;
      continue;
    }
    positions.set(node.id, { x: COLUMN_X[node.type], y: next[node.type] });
    next[node.type] += nodeHeight(node, expanded) + NODE_GAP;
  }
  return positions;
}
