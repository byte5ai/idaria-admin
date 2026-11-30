import type { PluginCatalogEntryDto } from "@/lib/core/agents";

/**
 * The plugin plus its installed capability parents (`depends_on`), parents
 * first, so a grant never lands on an agent before what it builds on. Only
 * capability plugins are granted to agents; anything else is skipped.
 */
export function grantOrder(
  catalog: readonly Pick<
    PluginCatalogEntryDto,
    "id" | "capability" | "depends_on"
  >[],
  pluginId: string,
): string[] {
  const byId = new Map(catalog.map((entry) => [entry.id, entry]));
  const order: string[] = [];
  const seen = new Set<string>();
  const visit = (id: string) => {
    // Marked before the parents: a dependency cycle must not recurse forever.
    if (seen.has(id)) return;
    seen.add(id);
    const entry = byId.get(id);
    if (entry?.capability !== true) return;
    for (const parent of entry.depends_on) visit(parent);
    order.push(id);
  };
  visit(pluginId);
  return order;
}
