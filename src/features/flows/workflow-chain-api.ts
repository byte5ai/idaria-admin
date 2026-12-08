/**
 * ADR 0435 — the runs a run started through `workflow` triggers. The kernel
 * has no lookup by source run: the follow-ups are the runs of the workflows
 * whose active version follows this one, with `triggerSource.sourceRunId`
 * naming this run. A workflow that no longer follows this one is not asked.
 */
import {
  type ConductorRunListEntry,
  getConductorWorkflowGraph,
  listConductorRuns,
  listConductorWorkflows,
} from "@/lib/core/api";

import {
  EPHEMERAL_PREFIX,
  followsWorkflow,
  readWorkflowTriggerSource,
} from "./workflow-trigger";

export type FollowUpRun = {
  workflowSlug: string;
  workflowName: string;
  run: ConductorRunListEntry;
};

/** True for the runs of `entries` a run `sourceRunId` started. */
export function followUpsOf(
  entries: readonly ConductorRunListEntry[],
  sourceRunId: string,
): ConductorRunListEntry[] {
  return entries.filter(
    (run) =>
      readWorkflowTriggerSource(run.triggerKind, run.triggerSource)
        ?.sourceRunId === sourceRunId,
  );
}

export type FollowUps = {
  /** Workflows whose active version follows the source; 0 hides the section. */
  followers: number;
  runs: FollowUpRun[];
};

export async function listFollowUpRuns(
  sourceSlug: string,
  sourceRunId: string,
): Promise<FollowUps> {
  const { workflows } = await listConductorWorkflows();
  const candidates = workflows.filter(
    (workflow) =>
      workflow.slug !== sourceSlug &&
      workflow.activeVersionId !== null &&
      !workflow.slug.toLowerCase().startsWith(EPHEMERAL_PREFIX),
  );
  const graphs = await Promise.all(
    candidates.map((workflow) =>
      getConductorWorkflowGraph(workflow.slug).then(({ graph }) => ({
        workflow,
        follows: followsWorkflow(graph, sourceSlug),
      })),
    ),
  );
  const targets = graphs.filter((entry) => entry.follows);
  const runs = await Promise.all(
    targets.map(({ workflow }) =>
      listConductorRuns(workflow.slug).then(({ runs: entries }) =>
        followUpsOf(entries, sourceRunId).map((run) => ({
          workflowSlug: workflow.slug,
          workflowName: workflow.name,
          run,
        })),
      ),
    ),
  );
  return { followers: targets.length, runs: runs.flat() };
}
