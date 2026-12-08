/**
 * ADR 0417 — phases are presentation only. The canvas lays the steps of a
 * phase out in one row and draws a band behind each row; the engine never
 * reads any of it.
 */
import { type GraphPhase, groupByPhase, UNPHASED } from "./run-model";

export const NODE_WIDTH = 220;
/** Card height with the run line; bands leave room for it. */
export const NODE_HEIGHT = 104;
const GAP_X = 36;
const ROW_HEIGHT = 176;
const LEFT = 20;
const TOP = 44;
const BAND_LABEL = 36;
const BAND_PAD = 16;

export const TRIGGER_BAND = "__trigger";

type Point = { x: number; y: number };

export type LayoutStep = { id: string; phase?: string };

/**
 * One row per phase, in phase order, below the trigger row. Steps without a
 * (known) phase share a last row.
 */
export function phaseLayout(
  steps: readonly LayoutStep[],
  phases: readonly GraphPhase[],
): { trigger: Point; steps: Map<string, Point> } {
  const groups = groupByPhase(steps, phases).filter(
    (group) => group.steps.length > 0,
  );
  const positions = new Map<string, Point>();
  groups.forEach((group, row) => {
    group.steps.forEach((step, column) => {
      positions.set(step.id, {
        x: LEFT + column * (NODE_WIDTH + GAP_X),
        y: TOP + (row + 1) * ROW_HEIGHT,
      });
    });
  });
  return { trigger: { x: LEFT, y: TOP }, steps: positions };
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
  const minX = Math.min(...all.map((point) => point.x)) - BAND_PAD;
  const maxX = Math.max(...all.map((point) => point.x)) + NODE_WIDTH + BAND_PAD;
  return rows.map((row, index) => {
    const top = Math.min(...row.points.map((point) => point.y));
    const bottom = Math.max(...row.points.map((point) => point.y));
    return {
      id: row.id,
      index,
      x: minX,
      y: top - BAND_LABEL,
      width: Math.max(maxX - minX, NODE_WIDTH + 2 * BAND_PAD),
      height: bottom - top + NODE_HEIGHT + BAND_LABEL + BAND_PAD,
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
