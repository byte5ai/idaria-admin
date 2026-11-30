import { BROAD_REACH_CONFIRMATION_REQUIRED } from "@/lib/core/agents";
import { ApiError } from "@/lib/core/api";

/** The 409 of a write that would give an agent every connected system (#2054). */
export interface BroadReachRefusal {
  slug: string;
  /** `default_agent`: the agent would become a default agent. */
  change: "grant" | "default_agent";
  connectedSystems: number;
  systems: string[];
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
  const systems = Array.isArray(reach["systems"]) ? reach["systems"] : [];
  return {
    slug: typeof body["slug"] === "string" ? body["slug"] : "",
    change: body["change"] === "default_agent" ? "default_agent" : "grant",
    connectedSystems:
      typeof reach["connected_systems"] === "number"
        ? reach["connected_systems"]
        : 0,
    systems: systems
      .map((system) => (isRecord(system) ? system["name"] : undefined))
      .filter((name): name is string => typeof name === "string"),
  };
}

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
