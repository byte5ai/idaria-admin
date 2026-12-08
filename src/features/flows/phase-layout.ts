/**
 * ADR 0417 — phases are presentation only. The canvas gives each phase a band
 * and lays its steps out inside it; the engine never reads any of it.
 */
import { type GraphPhase, groupByPhase, UNPHASED } from "./run-model";

export const NODE_WIDTH = 220;
/** Card height with the run line; bands leave room for it. */
export const NODE_HEIGHT = 104;
const GAP_X = 36;
/** One step below the other inside a band. */
const STEP_ROW = 156;
/** Space between two bands. */
const BAND_GAP = 36;
const LEFT = 20;
const TOP = 20;
/** The band's caption stands left of its steps, clear of the edges. */
export const CAPTION_WIDTH = 190;
const BAND_PAD = 16;

export const TRIGGER_BAND = "__trigger";

type Point = { x: number; y: number };

export type LayoutStep = { id: string; phase?: string };
export type LayoutEdge = { source: string; target: string };

/**
 * Depth of each step inside its phase: how many steps of the same phase run
 * before it. A chain stands one below the other, a branch side by side.
 */
function depthsWithin(
  ids: readonly string[],
  edges: readonly LayoutEdge[],
): Map<string, number> {
  const inside = new Set(ids);
  const local = edges.filter(
    (edge) => inside.has(edge.source) && inside.has(edge.target),
  );
  const depth = new Map(ids.map((id) => [id, 0]));
  // Longest path, bounded by the step count so a cycle cannot run away.
  for (let round = 0; round < ids.length; round += 1) {
    let changed = false;
    for (const edge of local) {
      const next = (depth.get(edge.source) ?? 0) + 1;
      if (next > (depth.get(edge.target) ?? 0) && next < ids.length) {
        depth.set(edge.target, next);
        changed = true;
      }
    }
    if (!changed) break;
  }
  return depth;
}

/**
 * The trigger on top, then one band per phase in phase order. Steps without
 * a (known) phase share a last band.
 */
export function phaseLayout(
  steps: readonly LayoutStep[],
  phases: readonly GraphPhase[],
  edges: readonly LayoutEdge[] = [],
): { trigger: Point; steps: Map<string, Point> } {
  const groups = groupByPhase(steps, phases).filter(
    (group) => group.steps.length > 0,
  );
  const positions = new Map<string, Point>();
  const left = LEFT + CAPTION_WIDTH;
  const trigger = { x: left, y: TOP + BAND_PAD };
  let top = trigger.y + NODE_HEIGHT + 2 * BAND_PAD + BAND_GAP;
  for (const group of groups) {
    const depth = depthsWithin(
      group.steps.map((step) => step.id),
      edges,
    );
    const columns = new Map<number, number>();
    let rows = 0;
    for (const step of group.steps) {
      const row = depth.get(step.id) ?? 0;
      const column = columns.get(row) ?? 0;
      columns.set(row, column + 1);
      rows = Math.max(rows, row + 1);
      positions.set(step.id, {
        x: left + column * (NODE_WIDTH + GAP_X),
        y: top + row * STEP_ROW,
      });
    }
    top += (rows - 1) * STEP_ROW + NODE_HEIGHT + 2 * BAND_PAD + BAND_GAP;
  }
  return { trigger, steps: positions };
}

export type Band = {
  id: string;
  /** Index in display order, 0 = trigger row. */
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type BandNodeInput = { id: string; phase?: string; position: Point };

/**
 * Bands follow where the nodes are, so a dragged node keeps its band around
 * it. All bands share the width of the widest row.
 */
export function bandsFor(
  steps: readonly BandNodeInput[],
  trigger: Point | null,
  phases: readonly GraphPhase[],
): Band[] {
  const groups = groupByPhase(steps, phases).filter(
    (group) => group.steps.length > 0,
  );
  const rows: { id: string; points: Point[] }[] = [
    ...(trigger ? [{ id: TRIGGER_BAND, points: [trigger] }] : []),
    ...groups.map((group) => ({
      id: group.phaseId,
      points: group.steps.map((step) => step.position),
    })),
  ];
  const all = rows.flatMap((row) => row.points);
  if (all.length === 0) return [];
  const minX =
    Math.min(...all.map((point) => point.x)) - BAND_PAD - CAPTION_WIDTH;
  const maxX = Math.max(...all.map((point) => point.x)) + NODE_WIDTH + BAND_PAD;
  return rows.map((row, index) => {
    const top = Math.min(...row.points.map((point) => point.y));
    const bottom = Math.max(...row.points.map((point) => point.y));
    return {
      id: row.id,
      index,
      x: minX,
      y: top - BAND_PAD,
      width: Math.max(maxX - minX, NODE_WIDTH + CAPTION_WIDTH + 2 * BAND_PAD),
      height: bottom - top + NODE_HEIGHT + 2 * BAND_PAD,
    };
  });
}

export { UNPHASED };

export type BandLabels = {
  trigger: { label: string; description?: string };
  unphased: string;
};

export type BandSpec = Band & {
  number: number;
  label: string;
  description?: string;
};

/** Bands with their captions; numbering follows the display order. */
export function labelledBands(
  bands: readonly Band[],
  phases: readonly GraphPhase[],
  labels: BandLabels,
): BandSpec[] {
  return bands.map((band) => {
    if (band.id === TRIGGER_BAND) {
      return { ...band, number: band.index + 1, ...labels.trigger };
    }
    const phase = phases.find((entry) => entry.id === band.id);
    return {
      ...band,
      number: band.index + 1,
      label: phase?.label ?? labels.unphased,
      ...(phase?.description ? { description: phase.description } : {}),
    };
  });
}
