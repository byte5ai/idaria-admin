import { isFacilitatorAgent, type OperatorAgentDto } from "@/lib/core/agents";
import type { ChannelsListDto } from "@/lib/core/channels";

import type { CanvasGraph, SystemData } from "./canvas-model";

/** Select value of „a key the channel has not reported yet“. */
export const OTHER_KEY = "\u0000other";

export const CHANNEL_KEY_MAX = 500;
export const CHANNEL_TYPE_MAX = 64;

export type ConversationChoice = {
  key: string;
  label: string;
  /** Slug the conversation is bound to today. */
  boundSlug: string | null;
  boundName: string | null;
};

/** Agents a binding or a plugin can name: a facilitator takes neither. */
export function linkableAgents(
  agents: readonly OperatorAgentDto[],
): OperatorAgentDto[] {
  return agents.filter((agent) => !isFacilitatorAgent(agent));
}

/** Channel types a binding can name, as the canvas draws them. */
export function channelTypesOf(graph: CanvasGraph): string[] {
  return graph.nodes.flatMap((node) =>
    node.type === "channel" ? [node.data.channelType] : [],
  );
}

/** The live conversations of a channel type; a stale one cannot be bound. */
export function conversationChoices(
  channels: ChannelsListDto | undefined,
  channelType: string,
): ConversationChoice[] {
  return (channels?.channels ?? [])
    .filter((channel) => channel.channel_type === channelType && !channel.stale)
    .map((channel) => ({
      key: channel.channel_key,
      label: channel.label || channel.channel_key,
      boundSlug: channel.bound_agent_slug,
      boundName: channel.bound_agent_name ?? channel.bound_agent_slug,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/** Plugins that can be granted: a plugin without a package runs nowhere. */
export function grantablePlugins(graph: CanvasGraph): SystemData[] {
  return graph.nodes.flatMap((node) =>
    node.type === "system" && node.data.type === "plugin" && !node.data.missing
      ? [node.data]
      : [],
  );
}

/** The agent holds the plugin, switched on. */
export function holdsPlugin(
  agent: OperatorAgentDto | undefined,
  pluginId: string,
): boolean {
  return (
    agent?.plugins.some((row) => row.id === pluginId && row.enabled) ?? false
  );
}

/** What the binding dialog writes, or `null` while something is missing. */
export function bindingInput(form: {
  channelType: string;
  conversation: string;
  otherKey: string;
  agentSlug: string;
}): { channelType: string; channelKey: string; agentSlug: string } | null {
  const channelType = form.channelType.trim();
  const channelKey =
    form.conversation === OTHER_KEY || form.conversation === ""
      ? form.otherKey.trim()
      : form.conversation;
  if (!channelType || !channelKey || !form.agentSlug) return null;
  return { channelType, channelKey, agentSlug: form.agentSlug };
}
