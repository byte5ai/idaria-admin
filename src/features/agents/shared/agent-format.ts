import {
  isModelRef,
  type ModelPolicy,
  type ModelRef,
  type OperatorAgentDto,
} from "@/lib/core/agents";
import { FALLBACK_AGENT_SLUG } from "@/lib/core/agents";

export function refLabel(ref: ModelRef): string {
  return `${ref.provider}:${ref.model}`;
}

/** The protected fallback: the seeded row or the active platform pointer. */
export function isFallbackAgent(
  agent: Pick<OperatorAgentDto, "id" | "slug">,
  fallbackId: string | null,
): boolean {
  return agent.slug === FALLBACK_AGENT_SLUG || agent.id === fallbackId;
}

export function fallbackRefOf(policy: ModelPolicy | undefined): string | null {
  if (!policy) return null;
  if (isModelRef(policy.fallback)) return refLabel(policy.fallback);
  return policy.fallback === "auto" ? "auto" : null;
}

/** Channel plugin id to the type its keys are reported under. */
export function deriveChannelType(pluginId: string): string {
  const match = pluginId.match(/(?:^|[./])channel[./-]([a-z0-9_-]+)/i);
  if (match?.[1]) return match[1].toLowerCase();
  const last = pluginId.split(/[./]/).pop();
  return (last ?? pluginId).toLowerCase();
}
