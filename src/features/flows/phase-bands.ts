import type { PhaseNode } from "./designer-canvas";
import {
  type BandLabels,
  bandsFor,
  labelledBands,
  TRIGGER_BAND,
} from "./phase-layout";
import type { GraphPhase, PhaseState } from "./run-model";

export const BAND_PREFIX = "__band:";

type Point = { x: number; y: number };

/**
 * ADR 0417 — the band nodes behind the steps, one per phase row. They are
 * drawings: not selectable, not draggable, never saved.
 */
export function phaseBandNodes({
  steps,
  trigger,
  phases,
  labels,
  phaseStates,
}: {
  steps: readonly { id: string; phase?: string; position: Point }[];
  trigger: Point | null;
  phases: readonly GraphPhase[];
  labels: BandLabels;
  /** Present while a run is laid over the canvas. */
  phaseStates?: ReadonlyMap<string, PhaseState>;
}): PhaseNode[] {
  if (phases.length === 0) return [];
  return labelledBands(bandsFor(steps, trigger, phases), phases, labels).map(
    (band) => {
      const state = !phaseStates
        ? undefined
        : band.id === TRIGGER_BAND
          ? ("done" as const)
          : phaseStates.get(band.id);
      return {
        id: `${BAND_PREFIX}${band.id}`,
        type: "phase",
        position: { x: band.x, y: band.y },
        // Derived on every render, never measured by the canvas: the size
        // is known, so the node is shown without waiting for a measurement.
        width: band.width,
        height: band.height,
        measured: { width: band.width, height: band.height },
        zIndex: -1,
        draggable: false,
        selectable: false,
        deletable: false,
        focusable: false,
        data: {
          number: band.number,
          label: band.label,
          ...(band.description ? { description: band.description } : {}),
          width: band.width,
          height: band.height,
          ...(state ? { state } : {}),
        },
      };
    },
  );
}
