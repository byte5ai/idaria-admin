import {
  callJson,
  isFacilitatorAgent,
  type OperatorAgentDto,
  revisionField,
} from "@/lib/core/agents";
import { ApiError } from "@/lib/core/api";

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

/** Why the assignment alone does not let a lead ask a member (ADR 0387). */
export const TEAM_CONSULTATION_REASONS = [
  "lead_is_default_agent",
  "lead_not_active",
  "member_not_active",
  "archetype",
] as const;

export type TeamConsultationReason = (typeof TEAM_CONSULTATION_REASONS)[number];

/** Whether the lead can ask one member, as the kernel's broker decides it. */
export type TeamConsultationDto = {
  ready?: boolean;
  /** What makes it ready: the assignment, an own grant, or nothing. */
  by?: string | null;
  /** Absent on a kernel that predates the reason; `null` = nothing blocks. */
  reason?: string | null;
};

/** One agent's team as `GET /v1/operator/agents/:slug/team` reports it. */
export type AgentTeamDto = {
  slug: string;
  /** Revision of the lead's team (ADR 0277); a write carries it. */
  revision: number;
  lead: { slug: string; name: string } | null;
  members: Array<{
    slug: string;
    name: string;
    consultation?: TeamConsultationDto;
  }>;
};

/**
 * How a lead asks one member: over the team, over an own grant, not at all
 * (with the kernel's reason), or not known yet. `default_lead`: the
 * instance's default agent holds base modules only (ADR 0366), so the team's
 * consultation does not apply to it (ADR 0387).
 */
export type TeamAsking =
  | "team"
  | "grant"
  | "default_lead"
  | "lead_not_active"
  | "member_not_active"
  | "archetype"
  | "not_ready"
  | "unknown";

const ASKING_BY_REASON: Record<TeamConsultationReason, TeamAsking> = {
  lead_is_default_agent: "default_lead",
  lead_not_active: "lead_not_active",
  member_not_active: "member_not_active",
  archetype: "archetype",
};

const isReason = (value: unknown): value is TeamConsultationReason =>
  (TEAM_CONSULTATION_REASONS as readonly unknown[]).includes(value);

/**
 * Reads what the kernel reports for `member` in the lead's team. A kernel
 * that sends `reason` is followed as it is. One that predates it says ready
 * for every member, so there the default agent as lead is named from what
 * this client knows (`leadIsDefault`).
 */
export function teamAsking(
  team: AgentTeamDto | null | undefined,
  member: string,
  leadIsDefault: boolean,
): TeamAsking {
  const reported = team?.members.find(
    (entry) => entry.slug === member,
  )?.consultation;
  const reportsReason = reported !== undefined && "reason" in reported;
  if (!reportsReason && leadIsDefault) return "default_lead";
  if (typeof reported?.ready !== "boolean") return "unknown";
  if (reported.ready && reported.by === "team") return "team";
  if (!reportsReason) return "not_ready";
  if (reported.ready && reported.by === "grant") return "grant";
  return isReason(reported.reason)
    ? ASKING_BY_REASON[reported.reason]
    : "not_ready";
}

const teamPath = (lead: string, member?: string) =>
  `/v1/operator/agents/${encodeURIComponent(lead)}/team${
    member === undefined ? "" : `/members/${encodeURIComponent(member)}`
  }`;

export function getAgentTeam(slug: string): Promise<AgentTeamDto> {
  return callJson<AgentTeamDto>(teamPath(slug));
}

/**
 * Puts `member` into the team of `lead`. Idempotent; carries the revision the
 * lead's team was read at, a stale one answers 409.
 */
export async function addTeamMember(
  lead: string,
  member: string,
  expectedRevision: number | undefined,
): Promise<void> {
  await callJson(teamPath(lead, member), {
    method: "PUT",
    body: JSON.stringify(revisionField(expectedRevision)),
  });
}

/** Takes `member` out of the team of `lead`. */
export async function removeTeamMember(
  lead: string,
  member: string,
  expectedRevision: number | undefined,
): Promise<void> {
  await callJson(teamPath(lead, member), {
    method: "DELETE",
    body: JSON.stringify(revisionField(expectedRevision)),
  });
}

/** Refusals of the team routes this client can put into words. */
export const TEAM_ERROR_CODES = [
  "self_member",
  "not_found",
  "archetype_omits",
  "team_member_has_lead",
  "team_cycle",
  "preview_draft_agent",
  "config_revision_conflict",
] as const;

export type TeamErrorCode = (typeof TEAM_ERROR_CODES)[number];

/** The kernel's refusal when it is one this client can name, else `null`. */
export function parseTeamErrorCode(err: unknown): TeamErrorCode | null {
  const code = err instanceof ApiError ? err.code : null;
  return code !== null && (TEAM_ERROR_CODES as readonly string[]).includes(code)
    ? (code as TeamErrorCode)
    : null;
}

/** Why two agents cannot be lead and member; `null` = they can. */
export type TeamRefusal = "self" | "facilitator" | "cycle" | "same";

/** The lead of `slug`, when it has one. */
export function leadOf(
  slug: string,
  teams: readonly TeamRelation[],
): string | null {
  return teams.find((team) => team.member === slug)?.lead ?? null;
}

/** Every lead above `slug`, nearest first. */
function leadsAbove(slug: string, teams: readonly TeamRelation[]): string[] {
  const chain: string[] = [];
  for (
    let at = leadOf(slug, teams);
    at !== null && !chain.includes(at);
    at = leadOf(at, teams)
  ) {
    chain.push(at);
  }
  return chain;
}

/**
 * What the kernel would refuse, known before asking: an agent in its own
 * team, a facilitator on either end, a circle, or a pair that already is one.
 */
export function teamRefusal(
  lead: OperatorAgentDto | undefined,
  member: OperatorAgentDto | undefined,
  teams: readonly TeamRelation[],
): TeamRefusal | null {
  if (!lead || !member) return null;
  if (lead.slug === member.slug) return "self";
  if (isFacilitatorAgent(lead) || isFacilitatorAgent(member)) {
    return "facilitator";
  }
  if (leadOf(member.slug, teams) === lead.slug) return "same";
  return leadsAbove(lead.slug, teams).includes(member.slug) ? "cycle" : null;
}
