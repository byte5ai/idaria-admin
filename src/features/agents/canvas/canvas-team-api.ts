import type { OperatorAgentDto } from "@/lib/core/agents";

/**
 * Who leads whom: the team relation between agents (lead → member). A team
 * orders the workforce and takes its members along into a channel; it gives
 * no instructions and no data access (agents stay peers, ADRs 0012, 0013).
 */
export type TeamRelation = {
  /** Slug of the agent that leads the team. */
  lead: string;
  /** Slug of the agent that belongs to it. */
  member: string;
};

const isSlug = (value: unknown): value is string =>
  typeof value === "string" && value !== "";

/**
 * The team relations the agents list reports: every agent carries
 * `team: { lead, members }` in slugs. Read defensively, a kernel that
 * predates teams does not send the field and the canvas draws no team. A
 * pair named from both ends counts once.
 */
export function teamsOfAgents(
  agents: readonly OperatorAgentDto[],
): TeamRelation[] {
  const pairs = agents.flatMap((agent) => {
    const team = (agent as { team?: unknown }).team;
    if (typeof team !== "object" || team === null) return [];
    const { lead, members } = team as { lead?: unknown; members?: unknown };
    return [
      ...(isSlug(lead) ? [{ lead, member: agent.slug }] : []),
      ...(Array.isArray(members) ? members : [])
        .filter(isSlug)
        .map((member) => ({ lead: agent.slug, member })),
    ];
  });
  const seen = new Set<string>();
  return pairs.filter(({ lead, member }) => {
    const key = `${lead}\n${member}`;
    if (lead === member || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
