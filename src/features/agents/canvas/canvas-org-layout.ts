import { STACK_HEIGHT } from "./canvas-fold";
import {
  type AgentData,
  CARD_HEIGHT,
  nodeHeight,
  type Point,
} from "./canvas-model";
import {
  orderAgents,
  type OrgNodeSpec,
  type OrgViewGraph,
} from "./canvas-org-model";

/** Every card is this wide (`w-260`). */
export const CARD_WIDTH = 260;
/** An agent in the org chart is a person's card: picture, name, role. */
export const ORG_AGENT_WIDTH = 320;
export const ORG_AGENT_HEIGHT = 116;
export const ENTRY_HEIGHT = 72;
/** Between two cards under one lead, and between two trees. */
export const SIBLING_GAP = 40;
/** Between a lead and its members: the tree's lines turn in the middle. */
export const LEVEL_GAP = 96;
/** Between two bands of trees, once the top level wraps. */
export const BAND_GAP = 88;
/**
 * Trees stand side by side up to this width, then a new band starts. Three
 * cards: at reading size (`READABLE_ZOOM`) a band then fits the canvas
 * beside the inspector, and a long chart only scrolls downwards.
 */
export const WRAP_WIDTH = 1100;
/** Between the agent in focus and what stands beside it. */
export const STREAM_GAP = 110;
/** Between two cards that stand beside the agent in focus. */
export const STREAM_STACK_GAP = 16;
/** A heading stands this far above what it names. */
export const HEADING_GAP = 32;
/** The agents' heading stands above the headings of the first level. */
const AGENTS_HEADING_GAP = HEADING_GAP + 36;

export type OrgRow = "entries" | "agents" | "systems" | "externals";

export type OrgHeading = { row: OrgRow; position: Point };

export type OrgLayout = {
  positions: Map<string, Point>;
  headings: OrgHeading[];
};

/** A forest over the agents: who stands under whom. */
export type Forest = {
  roots: string[];
  children: ReadonlyMap<string, readonly string[]>;
  parent: ReadonlyMap<string, string>;
};

/**
 * Builds the forest the team relation spells out. `ids` gives the order of
 * siblings and roots. An agent stands under its first lead only; a second
 * lead or a relation that would close a circle places nobody (its line is
 * still drawn, as a cross-link). Trees with members come before single cards.
 */
export function buildForest(
  ids: readonly string[],
  relations: ReadonlyArray<{ lead: string; member: string }>,
): Forest {
  const known = new Set(ids);
  const parent = new Map<string, string>();
  const leads = (id: string): string[] => {
    const chain: string[] = [];
    for (let at = parent.get(id); at !== undefined; at = parent.get(at)) {
      chain.push(at);
    }
    return chain;
  };
  for (const { lead, member } of relations) {
    if (!known.has(lead) || !known.has(member) || lead === member) continue;
    if (parent.has(member)) continue;
    if (leads(lead).includes(member)) continue;
    parent.set(member, lead);
  }
  const children = new Map<string, string[]>();
  for (const id of ids) {
    const lead = parent.get(id);
    if (lead === undefined) continue;
    children.set(lead, [...(children.get(lead) ?? []), id]);
  }
  const top = ids.filter((id) => !parent.has(id));
  return {
    roots: [
      ...top.filter((id) => children.has(id)),
      ...top.filter((id) => !children.has(id)),
    ],
    children,
    parent,
  };
}

/** Room a card takes besides itself, and how tall its level has to be. */
type Extent = { left: number; right: number; height: number };

const PLAIN: Extent = { left: 0, right: 0, height: ORG_AGENT_HEIGHT };

/** A tree as it is placed: its width and where each card's middle sits. */
type Shape = {
  id: string;
  width: number;
  /** Middle of the card, from the left edge of the tree. */
  center: number;
  kids: Array<{ offset: number; shape: Shape }>;
};

function shapeOf(
  id: string,
  forest: Forest,
  extentOf: (id: string) => Extent,
): Shape {
  const extent = extentOf(id);
  const leftNeed = ORG_AGENT_WIDTH / 2 + extent.left;
  const rightNeed = ORG_AGENT_WIDTH / 2 + extent.right;
  const members = forest.children.get(id) ?? [];
  if (members.length === 0) {
    return { id, width: leftNeed + rightNeed, center: leftNeed, kids: [] };
  }
  const shapes = members.map((member) => shapeOf(member, forest, extentOf));
  const offsets = shapes.map((_, index) =>
    shapes
      .slice(0, index)
      .reduce((sum, shape) => sum + shape.width + SIBLING_GAP, 0),
  );
  const last = shapes.length - 1;
  const membersWidth = offsets[last] + shapes[last].width;
  // A lead stands over the middle of its members.
  const middle =
    (offsets[0] + shapes[0].center + offsets[last] + shapes[last].center) / 2;
  const shift = Math.max(0, leftNeed - middle);
  const center = middle + shift;
  return {
    id,
    width: Math.max(membersWidth + shift, center + rightNeed),
    center,
    kids: shapes.map((shape, index) => ({
      offset: offsets[index] + shift,
      shape,
    })),
  };
}

function depthOf(shape: Shape): number {
  return 1 + Math.max(0, ...shape.kids.map((kid) => depthOf(kid.shape)));
}

function streamHeight(
  node: OrgNodeSpec,
  expanded: ReadonlySet<string>,
): number {
  switch (node.type) {
    case "channel":
      return nodeHeight(node, expanded);
    case "entry":
      return ENTRY_HEIGHT;
    case "stack":
      return STACK_HEIGHT;
    default:
      return CARD_HEIGHT;
  }
}

function stackHeight(
  nodes: readonly OrgNodeSpec[],
  expanded: ReadonlySet<string>,
): number {
  return nodes.reduce(
    (sum, node, index) =>
      sum + streamHeight(node, expanded) + (index > 0 ? STREAM_STACK_GAP : 0),
    0,
  );
}

/** What stands beside the agent in focus: entries left, systems right. */
function streamsOf(view: OrgViewGraph) {
  const others = view.nodes.filter((node) => node.type !== "agent");
  return {
    entries: others.filter(
      (node) => node.type === "channel" || node.type === "entry",
    ),
    systems: others.filter(
      (node) => node.type === "system" || node.type === "stack",
    ),
    externals: others.filter((node) => node.type === "external"),
  };
}

/**
 * Where every card of the org chart stands: a tree from top to bottom, the
 * lead over its members, agents without a team side by side on the top
 * level, wrapped into bands. The agent in focus gets room on its level for
 * what reaches it (left) and what it reaches (right); the tree stays as it
 * is and only moves apart. Pure and deterministic.
 */
export function layoutOrgChart(
  view: OrgViewGraph,
  expanded: ReadonlySet<string> = new Set(),
): OrgLayout {
  const agents = orderAgents(
    view.nodes.flatMap((node) =>
      node.type === "agent" ? [node.data as AgentData] : [],
    ),
  );
  const positions = new Map<string, Point>();
  if (agents.length === 0) return { positions, headings: [] };

  const idOf = new Map(
    view.nodes.flatMap((node) =>
      node.type === "agent" ? [[node.data.slug, node.id] as const] : [],
    ),
  );
  const ids = agents.map((agent) => idOf.get(agent.slug) as string);
  const forest = buildForest(
    ids,
    view.edges.flatMap((edge) =>
      edge.data.kind === "team"
        ? [{ lead: edge.source, member: edge.target }]
        : [],
    ),
  );

  const focus = view.focus !== undefined && ids.includes(view.focus);
  const streams = streamsOf(view);
  const beside = CARD_WIDTH + STREAM_GAP;
  const focusExtent: Extent = {
    left: streams.entries.length > 0 ? beside : 0,
    right:
      (streams.systems.length > 0 ? beside : 0) +
      (streams.externals.length > 0 ? beside : 0),
    height: Math.max(
      ORG_AGENT_HEIGHT,
      stackHeight(streams.entries, expanded),
      stackHeight(streams.systems, expanded),
      stackHeight(streams.externals, expanded),
    ),
  };
  const extentOf = (id: string) =>
    focus && id === view.focus ? focusExtent : PLAIN;

  // Which band a tree stands in is decided without the focus: selecting an
  // agent never moves a tree to another band.
  const bands: string[][] = [];
  let used = 0;
  for (const root of forest.roots) {
    const width = shapeOf(root, forest, () => PLAIN).width;
    const fits = used === 0 || used + SIBLING_GAP + width <= WRAP_WIDTH;
    if (fits && bands.length > 0) {
      bands[bands.length - 1].push(root);
      used += SIBLING_GAP + width;
    } else {
      bands.push([root]);
      used = width;
    }
  }

  let bandTop = 0;
  for (const band of bands) {
    const shapes = band.map((root) => shapeOf(root, forest, extentOf));
    const levels = Math.max(...shapes.map(depthOf));
    const heights = Array.from({ length: levels }, () => ORG_AGENT_HEIGHT);
    const measure = (shape: Shape, level: number) => {
      heights[level] = Math.max(heights[level], extentOf(shape.id).height);
      for (const kid of shape.kids) measure(kid.shape, level + 1);
    };
    for (const shape of shapes) measure(shape, 0);
    const tops = heights.map(
      (_, level) =>
        bandTop +
        heights
          .slice(0, level)
          .reduce((sum, height) => sum + height + LEVEL_GAP, 0),
    );
    const place = (shape: Shape, left: number, level: number) => {
      positions.set(shape.id, {
        x: left + shape.center - ORG_AGENT_WIDTH / 2,
        y: tops[level],
      });
      for (const kid of shape.kids) {
        place(kid.shape, left + kid.offset, level + 1);
      }
    };
    let left = 0;
    for (const shape of shapes) {
      place(shape, left, 0);
      left += shape.width + SIBLING_GAP;
    }
    bandTop = tops[levels - 1] + heights[levels - 1] + BAND_GAP;
  }

  const headings: OrgHeading[] = [
    { row: "agents", position: { x: 0, y: -AGENTS_HEADING_GAP } },
  ];
  const at = focus ? positions.get(view.focus as string) : undefined;
  if (at) {
    const right = at.x + ORG_AGENT_WIDTH + STREAM_GAP;
    const columns: Array<[OrgRow, readonly OrgNodeSpec[], number]> = [
      ["entries", streams.entries, at.x - beside],
      ["systems", streams.systems, right],
      [
        "externals",
        streams.externals,
        right + (streams.systems.length > 0 ? beside : 0),
      ],
    ];
    for (const [row, nodes, x] of columns) {
      if (nodes.length === 0) continue;
      headings.push({ row, position: { x, y: at.y - HEADING_GAP } });
      let y = at.y;
      for (const node of nodes) {
        positions.set(node.id, { x, y });
        y += streamHeight(node, expanded) + STREAM_STACK_GAP;
      }
    }
  }
  return { positions, headings };
}
