import { useTranslations } from "next-intl";
import { useMemo } from "react";

import { listAgentPluginCatalog } from "@/lib/core/agents";
import { useResource } from "@/lib/use-resource";

import { channelTypeLabel } from "./agent-format";

/** Where people reach an agent without any channel plugin. */
export const WEB_CHANNEL = "web";

/**
 * The channels of this instance by the name people know: the web chat and
 * what the installed channel plugins report. A type nobody reports keeps its
 * own name.
 */
export function useChannelNames(): {
  types: string[];
  nameOf: (type: string) => string;
} {
  const t = useTranslations("agents_index");
  const catalog = useResource(() => listAgentPluginCatalog(), []);
  return useMemo(() => {
    const names = new Map<string, string>([
      [WEB_CHANNEL, t("availability.web_chat")],
    ]);
    for (const entry of catalog.data?.items ?? []) {
      if (entry.kind !== "channel") continue;
      const types = entry.channel_types ?? [];
      for (const type of types) {
        // One plugin can serve several types: its name then fits none of them.
        names.set(
          type,
          types.length === 1 ? entry.name : channelTypeLabel(type),
        );
      }
    }
    return {
      types: [...names.keys()],
      nameOf: (type) => names.get(type) ?? channelTypeLabel(type),
    };
  }, [catalog.data, t]);
}
