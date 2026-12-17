"use client";

import { listStorePlugins } from "./core/api";
import { useResource } from "./use-resource";

/**
 * Whether a plugin is installed here, for hints that only make sense with it.
 * False while loading and when the catalogue is not readable: no hint is
 * better than one about a plugin that is not there.
 */
export function usePluginInstalled(id: string): boolean {
  const plugins = useResource(() => listStorePlugins());
  return (
    plugins.data?.items.some(
      (plugin) =>
        plugin.id === id &&
        (plugin.install_state === "installed" ||
          plugin.install_state === "update-available"),
    ) ?? false
  );
}
