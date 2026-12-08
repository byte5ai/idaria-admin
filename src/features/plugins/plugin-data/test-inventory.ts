/** Test fixture: an empty inventory of plugin `p`, patched per case. */
import type { PluginDataInventory } from "./plugin-data-api";

export function inventory(
  patch: Partial<PluginDataInventory> = {},
): PluginDataInventory {
  return {
    plugin_id: "p",
    table_prefix: "plg_p_",
    installed: false,
    package_missing: false,
    relations: [],
    unattributed: [],
    contested: [],
    archetype: {
      schema: "plg_p",
      schema_exists: false,
      relations: [],
      roles: [],
      shared_with: [],
      agents_stay_disabled: false,
    },
    kernel_tables: [],
    memory: [],
    include: [],
    warnings: [],
    ...patch,
  };
}
