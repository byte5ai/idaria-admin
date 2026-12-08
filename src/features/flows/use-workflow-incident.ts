"use client";

import { useMemo } from "react";

import { type ConductorRunResult, getConductorRun } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { describeActionId } from "./graph";
import { listFlowWorkflows, type WorkflowIncident } from "./incidents";
import { stepStates } from "./run-model";

export type IncidentStep = {
  stepId: string;
  label: string;
  actionId?: string;
};

export type WorkflowIncidentView = {
  incident: WorkflowIncident | null;
  /** Human name of the service behind the failed step, when it names one. */
  service?: string;
  /** Labels of the steps the failed run never reached. */
  notRun: string[];
  /** The failed step, for marking it. */
  failedStepId?: string;
  reload: () => void;
};

/**
 * ADR 0419 — the open incident of one workflow, with what the failed run left
 * undone. Without the kernel feature there is simply no incident.
 */
export function useWorkflowIncident(
  slug: string | null,
  steps: readonly IncidentStep[],
  serverName: (serverId: string) => string | undefined,
): WorkflowIncidentView {
  const list = useResource(
    () => (slug ? listFlowWorkflows() : Promise.resolve({ workflows: [] })),
    [slug],
  );
  const incident =
    list.data?.workflows.find((workflow) => workflow.slug === slug)?.incident ??
    null;
  const runId = incident?.lastRunId ?? null;
  const run = useResource(
    () =>
      slug && runId
        ? getConductorRun(slug, runId)
        : Promise.resolve<ConductorRunResult | null>(null),
    [slug, runId],
  );

  const derived = useMemo(() => {
    const states = run.data
      ? stepStates(
          run.data.run,
          run.data.steps,
          steps.map((step) => step.stepId),
        )
      : null;
    const failedStepId =
      incident?.stepId ??
      (states
        ? [...states].find(([, state]) => state === "failed")?.[0]
        : undefined) ??
      undefined;
    const failed = steps.find((step) => step.stepId === failedStepId);
    const server =
      incident?.mcpServerId ??
      (failed?.actionId ? describeActionId(failed.actionId).server : undefined);
    return {
      failedStepId,
      service: server ? (serverName(server) ?? server) : undefined,
      notRun: states
        ? steps
            .filter((step) => states.get(step.stepId) === "skipped")
            .map((step) => step.label)
        : [],
    };
  }, [incident?.mcpServerId, incident?.stepId, run.data, serverName, steps]);

  return {
    incident,
    ...derived,
    reload: () => {
      void list.reload();
      void run.reload();
    },
  };
}
