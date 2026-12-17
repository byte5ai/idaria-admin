import {
  type AgentAvailability,
  reachesAnybody,
} from "@/lib/core/agent-availability";

export type AudienceMode = "everyone" | "some" | "nobody";

/** The one answer a stored availability gives to „who may use it“. */
export function audienceMode(value: AgentAvailability): AudienceMode {
  if (value.everyone) return "everyone";
  return value.principals.length > 0 ? "some" : "nobody";
}

/** People and groups survive a look at another answer: they are put back. */
export function withMode(
  value: AgentAvailability,
  mode: AudienceMode,
  kept: readonly string[],
): AgentAvailability {
  return {
    ...value,
    everyone: mode === "everyone",
    principals: mode === "some" ? [...kept] : [],
  };
}

/** Why nobody gets through, so the editor can say what to do. */
export function audienceGap(
  value: AgentAvailability,
  mode: AudienceMode,
): "people" | "channels" | null {
  if (reachesAnybody(value) || mode === "nobody") return null;
  return mode === "some" && value.principals.length === 0
    ? "people"
    : "channels";
}
