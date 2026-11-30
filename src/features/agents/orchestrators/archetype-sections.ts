import {
  archetypeOfAgent,
  FACILITATOR_ARCHETYPE,
  type OperatorAgentDto,
  STANDARD_ARCHETYPE,
} from "@/lib/core/agents";
import type { OperatorArchetypeDto } from "@/lib/core/archetypes";

export type ArchetypeSection = {
  id: string;
  /** The registered descriptor; absent = no installed plugin delivers it. */
  archetype: OperatorArchetypeDto | undefined;
  agents: OperatorAgentDto[];
};

/**
 * #2088: one section per archetype other than `standard`, for every
 * archetype the instance registers and every archetype an existing agent
 * still has (its plugin may be gone, the agents are not). The facilitator
 * comes first. `archetypes === null` = the middleware does not report them:
 * the facilitator section is shown anyway, as before the endpoint.
 */
export function archetypeSections(
  agents: readonly OperatorAgentDto[],
  archetypes: readonly OperatorArchetypeDto[] | null,
): ArchetypeSection[] {
  const registered = new Map(
    (archetypes ?? []).map((entry) => [entry.id, entry]),
  );
  const ids = new Set<string>(
    archetypes
      ? archetypes.filter((entry) => !entry.built_in).map((entry) => entry.id)
      : [FACILITATOR_ARCHETYPE],
  );
  for (const agent of agents) {
    const id = archetypeOfAgent(agent);
    if (id !== STANDARD_ARCHETYPE) ids.add(id);
  }
  ids.delete(STANDARD_ARCHETYPE);
  return [...ids]
    .sort(
      (a, b) =>
        Number(b === FACILITATOR_ARCHETYPE) -
          Number(a === FACILITATOR_ARCHETYPE) || a.localeCompare(b),
    )
    .map((id) => ({
      id,
      archetype: registered.get(id),
      agents: agents.filter((agent) => archetypeOfAgent(agent) === id),
    }));
}

/** The agents the orchestrator table shows: standard agents only. */
export function standardAgents(
  agents: readonly OperatorAgentDto[],
): OperatorAgentDto[] {
  return agents.filter(
    (agent) => archetypeOfAgent(agent) === STANDARD_ARCHETYPE,
  );
}
