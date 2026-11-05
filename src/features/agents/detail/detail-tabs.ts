export const DETAIL_TABS = [
  "identity",
  "model",
  "peers",
  "teams",
  "plugins",
  "tools",
  "memory",
] as const;

export type DetailTab = (typeof DETAIL_TABS)[number];

export function parseDetailTab(value: string | undefined): DetailTab {
  return DETAIL_TABS.includes(value as DetailTab)
    ? (value as DetailTab)
    : "identity";
}
