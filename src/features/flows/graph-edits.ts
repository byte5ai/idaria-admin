import type { ConductorPersonCandidate } from "@/lib/core/api";

type StepLike = {
  id?: unknown;
  human?: { channel?: unknown } & Record<string, unknown>;
  [key: string]: unknown;
};

function mapStep(
  graph: unknown,
  stepId: string,
  edit: (step: StepLike) => StepLike,
): unknown {
  const shape = (graph ?? {}) as { steps?: unknown };
  if (!Array.isArray(shape.steps)) return graph;
  return {
    ...shape,
    steps: shape.steps.map((step) =>
      (step as StepLike)?.id === stepId ? edit(step as StepLike) : step,
    ),
  };
}

export function setStepActionId(
  graph: unknown,
  stepId: string,
  actionId: string,
): unknown {
  return mapStep(graph, stepId, (step) => ({ ...step, actionId }));
}

export function setStepPrincipal(
  graph: unknown,
  stepId: string,
  candidate: ConductorPersonCandidate,
): unknown {
  return mapStep(graph, stepId, (step) => ({
    ...step,
    human: {
      ...(step.human ?? {}),
      principal: { kind: "user", ref: candidate.principalRef },
      channel: candidate.channelType,
    },
  }));
}

/** Undo a pick. `null` means the step had no channel before. */
export function resetStepPrincipal(
  graph: unknown,
  stepId: string,
  query: string,
  previousChannel: string | null,
): unknown {
  return mapStep(graph, stepId, (step) => {
    const human: Record<string, unknown> = {
      ...(step.human ?? {}),
      principal: { kind: "user", ref: query },
    };
    if (previousChannel === null) delete human["channel"];
    else human["channel"] = previousChannel;
    return { ...step, human };
  });
}

export function stepChannel(graph: unknown, stepId: string): string | null {
  const shape = (graph ?? {}) as { steps?: unknown };
  if (!Array.isArray(shape.steps)) return null;
  const step = (shape.steps as StepLike[]).find((item) => item?.id === stepId);
  const channel = step?.human?.channel;
  return typeof channel === "string" ? channel : null;
}
