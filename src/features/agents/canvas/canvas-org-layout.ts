import { STACK_HEIGHT } from "./canvas-fold";
import {
  type AgentData,
  agentNodeId,
  CARD_HEIGHT,
  nodeHeight,
  type Point,
} from "./canvas-model";
import {
  type AgentGroup,
  groupAgents,
  type OrgNodeSpec,
  type OrgViewGraph,
} from "./canvas-org-model";

/** Every card is this wide (`w-260`). */
export const CARD_WIDTH = 260;
/** An agent card in the org chart also says who may use it. */
export const ORG_AGENT_HEIGHT = 96;
export const ENTRY_HEIGHT = 72;
/** Between two rows: room for the lines that fan out. */
export const ROW_GAP = 150;
/** Between cards of the top and bottom rows. */
export const CARD_GAP = 32;
/** Between agents: the consultation lines run there. */
export const AGENT_GAP = 72;
export const AGENT_ROW_GAP = 56;
/** Agents a frame holds side by side before it wraps. */
export const AREA_WRAP = 4;
export const AREA_PAD = 24;
export const AREA_HEAD = 36;
export const AREA_GAP = 64;

export type OrgRow = "entries" | "agents" | "systems" | "externals";

export type AreaFrame = {
  key: string;
  grouping: AgentGroup["grouping"];
  name: string | null;
  count: number;
  position: Point;
  width: number;
  height: number;
};

export type OrgLayout = {
  positions: Map<string, Point>;
  /** Frames behind the agents of one area; none without areas. */
  frames: AreaFrame[];
  /** Top of each row that holds something, for its heading. */
  rows: Partial<Record<OrgRow, number>>;
  /** Left edge of the drawing. */
  left: number;
};

function rowOf(node: OrgNodeSpec): OrgRow {
  switch (node.type) {
    case "channel":
    case "entry":
      return "entries";
    case "agent":
      return "agents";
    case "external":
      return "externals";
    default:
      return "systems";
  }
}

function heightOf(node: OrgNodeSpec, expanded: ReadonlySet<string>): number {
  switch (node.type) {
    case "channel":
      return nodeHeight(node, expanded);
    case "agent":
      return ORG_AGENT_HEIGHT;
    case "entry":
      return ENTRY_HEIGHT;
    case "stack":
      return STACK_HEIGHT;
    default:
      return CARD_HEIGHT;
  }
}

type Placed = { x: number; width: number };

/** Lays out the agents' row: frames side by side, agents wrapped inside. */
function placeAgents(
  groups: readonly AgentGroup[],
  top: number,
): { positions: Map<string, Point>; frames: AreaFrame[]; bottom: number } {
  const framed = groups.some((group) => group.grouping !== "none");
  const pad = framed ? AREA_PAD : 0;
  const head = framed ? AREA_HEAD : 0;
  const positions = new Map<string, Point>();
  const frames: AreaFrame[] = [];
  let x = 0;
  let bottom = top;
  for (const group of groups) {
    const columns = Math.min(group.agents.length, AREA_WRAP);
    const lines = Math.ceil(group.agents.length / AREA_WRAP);
    group.agents.forEach((agent, index) => {
      positions.set(agentNodeId(agent.slug), {
        x: x + pad + (index % AREA_WRAP) * (CARD_WIDTH + AGENT_GAP),
        y:
          top +
          head +
          pad +
          Math.floor(index / AREA_WRAP) * (ORG_AGENT_HEIGHT + AGENT_ROW_GAP),
      });
    });
    const width = 2 * pad + columns * CARD_WIDTH + (columns - 1) * AGENT_GAP;
    const height =
      head + 2 * pad + lines * ORG_AGENT_HEIGHT + (lines - 1) * AGENT_ROW_GAP;
    if (framed) {
      frames.push({
        key: group.key,
        grouping: group.grouping,
        name: group.name,
        count: group.agents.length,
        position: { x, y: top },
        width,
        height,
      });
    }
    bottom = Math.max(bottom, top + height);
    x += width + (framed ? AREA_GAP : AGENT_GAP);
  }
  return { positions, frames, bottom };
}

/**
 * Places the cards of a row under (or above) what they link to: each wants
 * to stand at the mean centre of its partners, in that order, without
 * overlapping. Cards without a partner follow at the end. Deterministic: ties
 * keep the order of the model.
 */
function placeRow(
  ids: readonly string[],
  partners: ReadonlyMap<string, readonly string[]>,
  centers: ReadonlyMap<string, number>,
  start: number,
): Map<string, Placed> {
  const wanted = ids.map((id, index) => {
    const xs = (partners.get(id) ?? []).flatMap((partner) => {
      const center = centers.get(partner);
      return center === undefined ? [] : [center];
    });
    const center =
      xs.length === 0
        ? Number.POSITIVE_INFINITY
        : xs.reduce((sum, value) => sum + value, 0) / xs.length;
    return { id, index, center };
  });
  wanted.sort((a, b) => a.center - b.center || a.index - b.index);
  const placed = new Map<string, Placed>();
  let next = start;
  for (const card of wanted) {
    const desired = Number.isFinite(card.center)
      ? card.center - CARD_WIDTH / 2
      : next;
    const x = Math.max(desired, next);
    placed.set(card.id, { x, width: CARD_WIDTH });
    next = x + CARD_WIDTH + CARD_GAP;
  }
  return placed;
}

/**
 * Where every card of the org chart stands: entries on top, the agents in
 * their frames, the systems below them and the third-party systems at the
 * bottom. Pure and deterministic, so the same instance always draws the same.
 */
export function layoutOrgChart(
  view: OrgViewGraph,
  expanded: ReadonlySet<string> = new Set(),
): OrgLayout {
  const byRow: Record<OrgRow, OrgNodeSpec[]> = {
    entries: [],
    agents: [],
    systems: [],
    externals: [],
  };
  for (const node of view.nodes) byRow[rowOf(node)].push(node);

  // Who links to whom, in both directions.
  const partners = new Map<string, string[]>();
  const link = (a: string, b: string) =>
    partners.set(a, [...(partners.get(a) ?? []), b]);
  for (const edge of view.edges) {
    link(edge.source, edge.target);
    link(edge.target, edge.source);
  }

  const entriesHeight = Math.max(
    0,
    ...byRow.entries.map((node) => heightOf(node, expanded)),
  );
  const agentsTop = byRow.entries.length > 0 ? entriesHeight + ROW_GAP : 0;
  const agentData = byRow.agents.flatMap((node) =>
    node.type === "agent" ? [node.data] : [],
  ) as AgentData[];
  const agents = placeAgents(groupAgents(agentData), agentsTop);

  const positions = new Map<string, Point>(agents.positions);
  const centers = new Map<string, number>();
  for (const [id, point] of agents.positions) {
    centers.set(id, point.x + CARD_WIDTH / 2);
  }
  const left = Math.min(
    0,
    ...[...agents.positions.values()].map((point) => point.x),
  );

  const rows: Partial<Record<OrgRow, number>> = {};
  if (byRow.agents.length > 0) rows.agents = agentsTop;

  const entries = placeRow(
    byRow.entries.map((node) => node.id),
    partners,
    centers,
    left,
  );
  for (const [id, placed] of entries) {
    const node = byRow.entries.find((entry) => entry.id === id);
    // Short cards stand on the line of the agents' row, not at the top.
    const height = node ? heightOf(node, expanded) : entriesHeight;
    positions.set(id, { x: placed.x, y: entriesHeight - height });
  }
  if (byRow.entries.length > 0) rows.entries = 0;

  const systemsTop = agents.bottom + ROW_GAP;
  const systems = placeRow(
    byRow.systems.map((node) => node.id),
    partners,
    centers,
    left,
  );
  for (const [id, placed] of systems) {
    positions.set(id, { x: placed.x, y: systemsTop });
    centers.set(id, placed.x + CARD_WIDTH / 2);
  }
  if (byRow.systems.length > 0) rows.systems = systemsTop;

  const systemsHeight = Math.max(
    0,
    ...byRow.systems.map((node) => heightOf(node, expanded)),
  );
  const externalsTop = systemsTop + systemsHeight + ROW_GAP;
  const externals = placeRow(
    byRow.externals.map((node) => node.id),
    partners,
    centers,
    left,
  );
  for (const [id, placed] of externals) {
    positions.set(id, { x: placed.x, y: externalsTop });
  }
  if (byRow.externals.length > 0) rows.externals = externalsTop;

  return { positions, frames: agents.frames, rows, left };
}
