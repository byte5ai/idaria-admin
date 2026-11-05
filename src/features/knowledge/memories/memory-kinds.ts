import type { ExcerptSource, MemorableKind } from "@/lib/core/api";

export const MEMORY_KINDS: readonly MemorableKind[] = [
  "decision",
  "insight",
  "preference",
  "reference",
];

export const EXCERPT_SOURCES: readonly ExcerptSource[] = [
  "llm",
  "hint",
  "fallback",
];

export const LIMIT = {
  summary: 2000,
  rationale: 10_000,
  reason: 1000,
  excerpt: 300,
} as const;
