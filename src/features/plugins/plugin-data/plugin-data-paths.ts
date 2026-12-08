/**
 * #2574 (ADR 0425, D6) — the view "data of uninstalled plugins". A sibling of
 * `/capabilities/plugins`, not below it: every lowercase segment there could
 * be the id of a plugin (`/capabilities/plugins/[id]`).
 */
export const PLUGIN_DATA_PATH = "/capabilities/plugin-data";

export function pluginDataHref(pluginId: string): string {
  return `${PLUGIN_DATA_PATH}/${encodeURIComponent(pluginId)}`;
}
