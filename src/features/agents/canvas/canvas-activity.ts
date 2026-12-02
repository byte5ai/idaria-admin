import type { ExecutionOverviewDto } from "@/lib/core/agents";

import { stackNodeId } from "./canvas-fold";
import {
  agentNodeId,
  type CanvasEdgeSpec,
  channelNodeId,
} from "./canvas-model";

export type ActivityKind = "process" | "discussion" | "routine";

/** Something an agent is doing right now, as far as the instance tells. */
export type CanvasActivity = {
  id: string;
  kind: ActivityKind;
  agentSlug: string;
  /** Where it runs, when the instance knows. */
  channelType: string | null;
  channelKey: string | null;
};

export type RunningRoutine = {
  id: string;
  agentSlug: string | null;
  channel: string | null;
};

/**
 * What runs now, read from the execution overview and the routines. Ordinary
 * inbound turns are not in it: the kernel lists none while they run.
 */
export function activitiesOf(
  execution: ExecutionOverviewDto | undefined,
  routines: readonly RunningRoutine[],
): CanvasActivity[] {
  const reservations = execution?.reservations ?? [];
  const processes = (execution?.scopes ?? [])
    .filter((scope) => !scope.stopped)
    .map((scope) => {
      const held = reservations.find(
        (entry) =>
          entry.process_id === scope.process_id &&
          entry.agent_slug === scope.agent_slug,
      );
      return {
        id: `process:${scope.id}`,
        kind: "process" as const,
        agentSlug: scope.agent_slug,
        channelType: held?.channel_type ?? null,
        channelKey: held?.conversation_id ?? null,
      };
    });
  const discussions = (execution?.discussions ?? []).flatMap((run) =>
    run.participants.map((slug) => ({
      id: `discussion:${run.workflow_id}:${slug}`,
      kind: "discussion" as const,
      agentSlug: slug,
      channelType: run.conversation?.channel_type ?? null,
      channelKey: run.conversation?.conversation_id ?? null,
    })),
  );
  const scheduled = routines.flatMap((routine) =>
    routine.agentSlug
      ? [
          {
            id: `routine:${routine.id}`,
            kind: "routine" as const,
            agentSlug: routine.agentSlug,
            channelType: routine.channel,
            channelKey: null,
          },
        ]
      : [],
  );
  return [...processes, ...discussions, ...scheduled];
}

/** Agents with at least one activity. */
export function busyAgentsOf(
  activities: readonly CanvasActivity[],
): Set<string> {
  return new Set(activities.map((activity) => activity.agentSlug));
}

/**
 * The drawn lines an activity travels: the conversation's own line when it
 * is drawn, else the channel's line to the agent, else the folded stack.
 */
export function activeEdgeIds(
  edges: readonly CanvasEdgeSpec[],
  activities: readonly CanvasActivity[],
): Set<string> {
  const active = new Set<string>();
  for (const activity of activities) {
    if (activity.channelType === null) continue;
    const agent = agentNodeId(activity.agentSlug);
    const channel = channelNodeId(activity.channelType);
    const toAgent = edges.filter((edge) => edge.target === agent);
    const line =
      toAgent.find(
        (edge) =>
          edge.data.kind === "binding" &&
          edge.source === channel &&
          edge.data.channelKey === activity.channelKey,
      ) ??
      toAgent.find(
        (edge) => edge.data.kind === "routing" && edge.source === channel,
      ) ??
      toAgent.find((edge) => edge.source === channel) ??
      toAgent.find(
        (edge) => edge.source === stackNodeId("channels", activity.agentSlug),
      );
    if (line) active.add(line.id);
  }
  return active;
}
