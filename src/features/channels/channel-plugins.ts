import { isInstalled } from "@/lib/core/plugin-counts";
import type { Plugin } from "@/lib/core/store-types";

/** The channel plugins of the store, split by whether they are installed. */
export function splitChannelPlugins(plugins: readonly Plugin[]): {
  installed: Plugin[];
  available: Plugin[];
} {
  const channels = plugins
    .filter((plugin) => plugin.kind === "channel")
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    installed: channels.filter(isInstalled),
    available: channels.filter((plugin) => !isInstalled(plugin)),
  };
}
