export const DETAIL_TABS = [
  "identity",
  "availability",
  "model",
  "peers",
  "teams",
  "plugins",
  "work",
  "memory",
  "engine",
  "moderation",
] as const;

export type DetailTab = (typeof DETAIL_TABS)[number];

/** Tabs a standard agent has, in page order. */
export const STANDARD_TABS: readonly DetailTab[] = [
  "identity",
  "availability",
  "model",
  "peers",
  "teams",
  "plugins",
  "work",
  "memory",
];

/**
 * ADR 0023 / spec 2043 §2.3: a facilitator has no plugins, tools, memory,
 * conversations with other agents, helpers or schedules. Those tabs would only
 * offer a refusal, so they are not offered; the engine and its moderation
 * methods take their place.
 */
export const FACILITATOR_TABS: readonly DetailTab[] = [
  "identity",
  "model",
  "teams",
  "engine",
  "moderation",
];

export function parseDetailTab(value: string | undefined): DetailTab {
  // Merged into the capabilities; old links keep working.
  if (value === "tools") return "plugins";
  return DETAIL_TABS.includes(value as DetailTab)
    ? (value as DetailTab)
    : "identity";
}

export function tabsFor(isFacilitator: boolean): readonly DetailTab[] {
  return isFacilitator ? FACILITATOR_TABS : STANDARD_TABS;
}

/** A deep link to a tab this agent does not have lands on the first one. */
export function resolveTab(
  requested: DetailTab,
  tabs: readonly DetailTab[],
): DetailTab {
  return tabs.includes(requested) ? requested : (tabs[0] ?? "identity");
}

/** The four areas a standard agent's page leads with. */
export const TAB_GROUPS = [
  { id: "identity", tabs: ["identity"] },
  { id: "plugins", tabs: ["plugins"] },
  { id: "reach", tabs: ["availability", "teams"] },
  { id: "advanced", tabs: ["model", "memory", "work", "peers"] },
] as const satisfies readonly { id: string; tabs: readonly DetailTab[] }[];

export type TabGroup = (typeof TAB_GROUPS)[number];

/** `?tab=` still names the single tab, so every deep link keeps working. */
export function groupOf(tab: DetailTab): TabGroup {
  return (
    TAB_GROUPS.find((group) =>
      (group.tabs as readonly DetailTab[]).includes(tab),
    ) ?? TAB_GROUPS[0]
  );
}
