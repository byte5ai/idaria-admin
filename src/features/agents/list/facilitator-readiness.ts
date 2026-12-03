import type { OperatorAgentDto } from "@/lib/core/agents";
import {
  facilitationEnginePluginId,
  type FacilitationEngineStatus,
} from "@/lib/core/facilitators";

export type FacilitatorTeamsState =
  | "loading"
  | "ready"
  | "missing"
  | "provisioning"
  | "failed"
  /** The identity store is not wired, or the read failed. */
  | "unknown";

export type FacilitationEngineLoad =
  | { phase: "loading" }
  | { phase: "failed" }
  | { phase: "loaded"; status: FacilitationEngineStatus };

/** The facilitator's grant row for the instance's engine. */
export type EngineGrantState =
  "attached" | "disabled" | "missing" | "no_engine";

export function engineGrantState(
  agent: Pick<OperatorAgentDto, "plugins">,
  engine: FacilitationEngineLoad,
): EngineGrantState {
  if (engine.phase !== "loaded") return "no_engine";
  const pluginId = facilitationEnginePluginId(engine.status);
  if (pluginId === null) return "no_engine";
  const row = agent.plugins.find((plugin) => plugin.id === pluginId);
  if (!row) return "missing";
  return row.enabled ? "attached" : "disabled";
}

/**
 * #2066: the channels a facilitator can work on. Teams when its own Teams
 * identity is installed, and every other channel the kernel routes an own
 * bot of it on. `ready` = at least one.
 */
export function facilitatorChannels(
  agent: Pick<OperatorAgentDto, "own_identity_channels">,
  teams: FacilitatorTeamsState,
): { ready: boolean; channels: string[] } {
  const others = (agent.own_identity_channels ?? []).filter(
    (channel) => channel !== "teams",
  );
  const channels = [...(teams === "ready" ? ["teams"] : []), ...others];
  return { ready: channels.length > 0, channels };
}

// Product names, the same in every language.
const CHANNEL_LABELS: Readonly<Record<string, string>> = {
  teams: "Microsoft Teams",
  slack: "Slack",
  discord: "Discord",
  telegram: "Telegram",
  whatsapp: "WhatsApp",
};

export function channelLabel(channelType: string): string {
  return CHANNEL_LABELS[channelType] ?? channelType;
}

/** Ready on one channel identity, engine usable and attached. */
export function isFacilitatorReady(
  agent: Pick<OperatorAgentDto, "plugins" | "own_identity_channels">,
  teams: FacilitatorTeamsState,
  engine: FacilitationEngineLoad,
): boolean {
  return (
    facilitatorChannels(agent, teams).ready &&
    engine.phase === "loaded" &&
    engine.status.state === "ready" &&
    engineGrantState(agent, engine) === "attached"
  );
}
