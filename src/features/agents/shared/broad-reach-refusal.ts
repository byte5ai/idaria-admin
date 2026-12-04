import { BROAD_REACH_CONFIRMATION_REQUIRED } from "@/lib/core/agents";
import { ApiError } from "@/lib/core/api";

/**
 * Why the kernel asks. `grant` / `default_agent`: the agent would reach every
 * connected system (#2054). The team cases: everyone may use a lead, and gets
 * through it what a member delivers with its own rights.
 */
export type BroadReachChange =
  | "grant"
  | "default_agent"
  | "team_member"
  | "lead_available_to_everyone"
  | "member_grant";

const CHANGES: readonly BroadReachChange[] = [
  "grant",
  "default_agent",
  "team_member",
  "lead_available_to_everyone",
  "member_grant",
];

/** A member of a team and what everyone would reach through its lead. */
export interface TeamExposure {
  member: string;
  /** Grants beyond the base modules (`plugin:<id>`, `mcp:<server>/<tool>`). */
  grants: string[];
  /** Names of the systems these grants open. */
  systems: string[];
}

/** The 409 of a write the operator has to confirm before it is made. */
export interface BroadReachRefusal {
  slug: string;
  change: BroadReachChange;
  connectedSystems: number;
  systems: string[];
  /** Team cases: the leads everyone may use, or will by this write. */
  leads: string[];
  /** Team cases: per member what everyone would reach. */
  exposed: TeamExposure[];
}

/** Whether the refusal is about a team opening a member to everyone. */
export function isTeamReach(refusal: BroadReachRefusal): boolean {
  return refusal.change !== "grant" && refusal.change !== "default_agent";
}

/** The refusal's details, or `null` when `error` is not that refusal. */
export function broadReachRefusalOf(error: unknown): BroadReachRefusal | null {
  if (
    !(error instanceof ApiError) ||
    error.code !== BROAD_REACH_CONFIRMATION_REQUIRED
  ) {
    return null;
  }
  const body = parseBody(error.body);
  const reach = isRecord(body["reach"]) ? body["reach"] : {};
  const change = CHANGES.find((entry) => entry === body["change"]) ?? "grant";
  const lead = typeof body["lead"] === "string" ? [body["lead"]] : [];
  return {
    slug: typeof body["slug"] === "string" ? body["slug"] : "",
    change,
    connectedSystems:
      typeof reach["connected_systems"] === "number"
        ? reach["connected_systems"]
        : 0,
    systems: names(reach["systems"]),
    leads: [...lead, ...strings(body["leads"])],
    exposed: list(body["exposed"])
      .filter(isRecord)
      .map((entry) => ({
        member: typeof entry["member"] === "string" ? entry["member"] : "",
        grants: strings(entry["grants"]),
        systems: names(entry["systems"]),
      }))
      .filter((entry) => entry.member !== ""),
  };
}

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const strings = (value: unknown): string[] =>
  list(value).filter((entry): entry is string => typeof entry === "string");

/** The `name` of every `{ name }` in a list. */
const names = (value: unknown): string[] =>
  list(value)
    .map((entry) => (isRecord(entry) ? entry["name"] : undefined))
    .filter((name): name is string => typeof name === "string");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseBody(raw: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(raw);
    return isRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

const PLUGIN_GRANT = "plugin:";

/**
 * A grant as the kernel names it (`plugin:<id>`, `mcp:<server>/<tool>`) in
 * the words the admin shows elsewhere: the plugin's name. A grant nothing is
 * known about stays as it is.
 */
export function grantLabel(
  grant: string,
  pluginNames: ReadonlyMap<string, string>,
): string {
  if (!grant.startsWith(PLUGIN_GRANT)) return grant;
  return pluginNames.get(grant.slice(PLUGIN_GRANT.length)) ?? grant;
}
