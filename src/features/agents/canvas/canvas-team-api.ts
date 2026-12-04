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

/**
 * Reads team relations out of whatever the kernel answers. Rows without two
 * different slugs are dropped, a pair is kept once.
 */
export function parseTeamRelations(payload: unknown): TeamRelation[] {
  const rows =
    typeof payload === "object" && payload !== null && "teams" in payload
      ? (payload as { teams?: unknown }).teams
      : payload;
  if (!Array.isArray(rows)) return [];
  const seen = new Set<string>();
  return rows.flatMap((row: unknown) => {
    if (typeof row !== "object" || row === null) return [];
    const { lead, member } = row as { lead?: unknown; member?: unknown };
    if (typeof lead !== "string" || typeof member !== "string") return [];
    if (lead === "" || member === "" || lead === member) return [];
    const key = `${lead}\n${member}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ lead, member }];
  });
}

/**
 * The team relations of the instance. The kernel does not serve them yet:
 * until its route is agreed, the canvas knows of no team and draws none.
 * This is the only place that changes when the route exists.
 */
export async function loadCanvasTeams(): Promise<TeamRelation[]> {
  return parseTeamRelations([]);
}
