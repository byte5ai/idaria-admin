"use client";

import { useMemo, useState } from "react";

import {
  type ConductorRunListEntry,
  type ConductorRunResult,
  getConductorRun,
  listConductorRuns,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import type { CanvasRunOverlay } from "./designer-canvas";
import {
  type GraphPhase,
  groupByPhase,
  type PhaseState,
  phaseState,
  stepResultHeads,
  stepStates,
} from "./run-model";

export const LATEST_RUN = "latest";
export const NO_RUN = "none";

export type CanvasStepRef = { stepId: string; phase?: string };

export type CanvasRun = {
  runs: ConductorRunListEntry[];
  runsError: unknown;
  /** `latest`, `none` or a run id. */
  choice: string;
  setChoice: (choice: string) => void;
  result: ConductorRunResult | null;
  resultError: unknown;
  overlay: CanvasRunOverlay | null;
  phaseStates: ReadonlyMap<string, PhaseState>;
  reload: () => void;
};

/** The overlay of one run: states per step, the numbers each step reported. */
export function overlayFor(
  result: ConductorRunResult,
  stepIds: readonly string[],
): CanvasRunOverlay {
  const heads = stepResultHeads(result.steps);
  return {
    states: stepStates(result.run, result.steps, stepIds),
    summaries: new Map(
      [...heads].map(([stepId, head]) => [stepId, head.summary]),
    ),
    triggeredAt: result.run.startedAt,
  };
}

/**
 * ADR 0417 — the run laid over the canvas. Shows the newest run unless the
 * operator picks another one or none; a published workflow without runs
 * shows the plain graph.
 */
export function useCanvasRun(
  slug: string | null,
  steps: readonly CanvasStepRef[],
  phases: readonly GraphPhase[],
): CanvasRun {
  const [choice, setChoice] = useState<string>(LATEST_RUN);
  const runs = useResource(
    () =>
      slug
        ? listConductorRuns(slug).then((result) => result.runs)
        : Promise.resolve<ConductorRunListEntry[]>([]),
    [slug],
  );
  const runId =
    choice === NO_RUN
      ? null
      : choice === LATEST_RUN
        ? (runs.data?.[0]?.id ?? null)
        : choice;
  const result = useResource(
    () =>
      slug && runId
        ? getConductorRun(slug, runId)
        : Promise.resolve<ConductorRunResult | null>(null),
    [slug, runId],
  );

  const stepIds = useMemo(() => steps.map((step) => step.stepId), [steps]);
  const overlay = useMemo(
    () => (result.data ? overlayFor(result.data, stepIds) : null),
    [result.data, stepIds],
  );
  const phaseStates = useMemo(() => {
    if (!overlay) return new Map<string, PhaseState>();
    return new Map(
      groupByPhase(steps, phases).map((group) => [
        group.phaseId,
        phaseState(
          group.steps.map((step) => step.stepId),
          overlay.states,
        ),
      ]),
    );
  }, [overlay, phases, steps]);

  return {
    runs: runs.data ?? [],
    runsError: runs.error,
    choice,
    setChoice,
    result: result.data ?? null,
    resultError: result.error,
    overlay,
    phaseStates,
    reload: () => {
      void runs.reload();
      void result.reload();
    },
  };
}
