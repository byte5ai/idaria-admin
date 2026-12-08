"use client";

import { useMemo, useState } from "react";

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
  /** Loading the incident failed: unknown, which is not „no incident“. */
  error: unknown;
  /** Human name of the service behind the failed step, when it names one. */
  service?: string;
  /** Labels of the steps the failed run never reached. */
  notRun: string[];
  /** The failed step, for marking it. */
  failedStepId?: string;
  reload: () => void;
  /** Takes the acknowledged incident at once; a failed reload cannot undo it. */
  acknowledged: (incident: WorkflowIncident | null) => void;
};

/** Steps reachable from `from` along the edges, `from` excluded. */
function reachableFrom(
  from: string,
  edges: readonly { source: string; target: string }[],
): Set<string> {
  const seen = new Set<string>();
  const queue = [from];
  while (queue.length > 0) {
    const current = queue.shift();
    for (const edge of edges) {
      if (edge.source === current && !seen.has(edge.target)) {
        seen.add(edge.target);
        queue.push(edge.target);
      }
    }
  }
  seen.delete(from);
  return seen;
}

/**
 * ADR 0419 — the open incident of one workflow, with what the failed run left
 * undone. Without the kernel feature there is simply no incident.
 */
export function useWorkflowIncident(
  slug: string | null,
  steps: readonly IncidentStep[],
  serverName: (serverId: string) => string | undefined,
  edges: readonly { source: string; target: string }[] = [],
): WorkflowIncidentView {
  const [override, setOverride] = useState<{
    id: string;
    incident: WorkflowIncident | null;
  } | null>(null);
  const list = useResource(
    () => (slug ? listFlowWorkflows() : Promise.resolve({ workflows: [] })),
    [slug],
  );
  const listed =
    list.data?.workflows.find((workflow) => workflow.slug === slug)?.incident ??
    null;
  const incident =
    override && listed && override.id === listed.id
      ? override.incident
      : listed;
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
      // Only what the failure kept from running: steps after the failed one,
      // not branches a fallback path left untaken.
      notRun:
        states && failedStepId
          ? (() => {
              const after = reachableFrom(failedStepId, edges);
              return steps
                .filter(
                  (step) =>
                    after.has(step.stepId) &&
                    states.get(step.stepId) === "skipped",
                )
                .map((step) => step.label);
            })()
          : [],
    };
  }, [
    edges,
    incident?.mcpServerId,
    incident?.stepId,
    run.data,
    serverName,
    steps,
  ]);

  return {
    incident,
    error: list.error,
    acknowledged: (next) => {
      if (listed) {
        setOverride({
          id: listed.id,
          incident: next ?? {
            ...listed,
            acknowledgedAt: new Date().toISOString(),
          },
        });
      }
      void list.reload();
    },
    ...derived,
    reload: () => {
      void list.reload();
      void run.reload();
    },
  };
}
