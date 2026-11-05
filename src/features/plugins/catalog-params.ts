import type { StoreTab } from "@/lib/core/plugin-counts";

export const MAX_QUERY = 100;
export const SOURCES: readonly StoreTab[] = ["hub", "local", "installed"];
export const KINDS = [
  "all",
  "integration",
  "agent",
  "channel",
  "tool",
  "extension",
] as const;

export type KindFilter = (typeof KINDS)[number];

export function parseSource(value: string | undefined): StoreTab | undefined {
  return SOURCES.includes(value as StoreTab) ? (value as StoreTab) : undefined;
}

export function parseKind(value: string | undefined): KindFilter {
  return KINDS.includes(value as KindFilter) ? (value as KindFilter) : "all";
}

export function parseQuery(value: string | undefined): string {
  return (value ?? "").trim().slice(0, MAX_QUERY);
}
