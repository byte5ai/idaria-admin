/**
 * ADR 0418 — setting type `mcp_server`: a plugin names the catalog entry it
 * needs (`catalog_id`), the operator picks one of the connected servers of
 * that entry. Nobody types a server id.
 */
import { getStorePlugin, patchInstalledSecrets } from "@/lib/core/api";

import type { CatalogServer } from "./catalog-api";

export const MCP_SERVER_FIELD = "mcp_server";

/** Installed and install-time setup fields share these two members. */
export type SettingField = { key: string; type: string };

export function isMcpServerField(field: SettingField): boolean {
  return field.type === MCP_SERVER_FIELD;
}

export function fieldCatalogId(field: SettingField): string | undefined {
  const value = (field as SettingField & { catalog_id?: unknown }).catalog_id;
  return typeof value === "string" && value ? value : undefined;
}

/** Connected servers that may fill the field: same catalog entry only. */
export function serversForField(
  field: SettingField,
  servers: readonly CatalogServer[],
): CatalogServer[] {
  const catalogId = fieldCatalogId(field);
  return catalogId
    ? servers.filter((server) => server.catalogId === catalogId)
    : [];
}

/**
 * Writes the server into every `mcp_server` field of the plugin that names
 * this catalog entry. Returns the keys it set; none when the plugin has no
 * such field.
 */
export async function fillPluginServerSetting(
  pluginId: string,
  catalogId: string,
  serverId: string,
): Promise<string[]> {
  const detail = await getStorePlugin(pluginId);
  const keys = detail.plugin.setup_fields
    .filter(
      (field) => isMcpServerField(field) && fieldCatalogId(field) === catalogId,
    )
    .map((field) => field.key);
  if (keys.length === 0) return [];
  await patchInstalledSecrets(pluginId, {
    set: Object.fromEntries(keys.map((key) => [key, serverId])),
  });
  return keys;
}
