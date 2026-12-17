import {
  isModelRef,
  type ModelPolicy,
  type ModelRef,
  type OperatorAgentDto,
  type PluginCatalogEntryDto,
} from "@/lib/core/agents";

export function refLabel(ref: ModelRef): string {
  return `${ref.provider}:${ref.model}`;
}

/** The agent of the instance entry of the default-agent table (#2055). */
export function isDefaultAgent(
  agent: Pick<OperatorAgentDto, "id">,
  defaultId: string | null,
): boolean {
  return defaultId !== null && agent.id === defaultId;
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

/** Types of the installed channel plugins, each once, sorted. */
export function channelTypesOf(
  catalog: readonly Pick<PluginCatalogEntryDto, "id" | "kind">[],
): string[] {
  return [
    ...new Set(
      catalog
        .filter((entry) => entry.kind === "channel")
        .map((entry) => deriveChannelType(entry.id)),
    ),
  ].sort();
}

/** `teams` → „Teams“. */
export function channelTypeLabel(type: string): string {
  return type.charAt(0).toUpperCase() + type.slice(1);
}
