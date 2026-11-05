import type { Core, NodeSingular } from "cytoscape";

const COLUMN = 270;
const ROW = 68;
const TREE_GAP = 28;

/** Who comes first when a tree starts: people before what they caused. */
const RANK: Readonly<Record<string, number>> = {
  User: 0,
  ChannelIdentity: 0,
  Topic: 1,
  Plan: 1,
  Session: 1,
  Turn: 2,
  PlanStep: 2,
  Run: 3,
  MemorableKnowledge: 3,
  AgentInvocation: 4,
  ToolCall: 5,
  PalaiaExcerpt: 5,
};

const rankOf = (node: NodeSingular) => RANK[String(node.data("type"))] ?? 4;

type Point = { x: number; y: number };

/**
 * Reads left to right: person, session, turn, what came of it. Every node
 * hangs below the first node that reaches it, its other edges stay as links.
 */
export function treePositions(cy: Core): Record<string, Point> {
  const ordered = cy
    .nodes()
    .toArray()
    .sort((a, b) => rankOf(a) - rankOf(b) || a.id().localeCompare(b.id()));
  const seen = new Set<string>();
  const children = new Map<string, string[]>();
  const depths = new Map<string, number>();
  const roots: string[] = [];

  const unseenNeighbors = (node: NodeSingular) =>
    node
      .neighborhood()
      .nodes()
      .toArray()
      .filter((neighbor) => !seen.has(neighbor.id()))
      .sort((a, b) => rankOf(a) - rankOf(b));

  const walk = (start: NodeSingular) => {
    const queue = [start];
    for (let index = 0; index < queue.length; index += 1) {
      const node = queue[index] as NodeSingular;
      const depth = depths.get(node.id()) ?? 0;
      const kids = unseenNeighbors(node);
      kids.forEach((kid) => {
        seen.add(kid.id());
        depths.set(kid.id(), depth + 1);
      });
      children.set(
        node.id(),
        kids.map((kid) => kid.id()),
      );
      queue.push(...kids);
    }
  };

  for (const start of ordered) {
    if (seen.has(start.id())) continue;
    seen.add(start.id());
    roots.push(start.id());
    depths.set(start.id(), 0);
    walk(start);
  }

  const positions: Record<string, Point> = {};
  let cursor = 0;
  const place = (id: string): number => {
    const kids = children.get(id) ?? [];
    let y = cursor;
    if (kids.length === 0) {
      cursor += ROW;
    } else {
      const placed = kids.map(place);
      y = ((placed[0] ?? 0) + (placed[placed.length - 1] ?? 0)) / 2;
    }
    positions[id] = { x: (depths.get(id) ?? 0) * COLUMN, y };
    return y;
  };
  for (const root of roots) {
    place(root);
    cursor += TREE_GAP;
  }
  return positions;
}
