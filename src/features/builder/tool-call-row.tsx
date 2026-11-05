"use client";

import { useTranslations } from "next-intl";

import { Pre, Stack, TraceRow } from "@/components/ui";

import type { ToolItem } from "./use-builder-turn";

function pretty(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

/** One tool call: input and output on demand. */
export function ToolCallRow({ item }: { item: ToolItem }) {
  const t = useTranslations("builder");
  const pending = item.output === null;
  return (
    <TraceRow
      name={item.toolId}
      status={
        pending
          ? { tone: "neutral", label: t("tool.running") }
          : item.isError
            ? { tone: "down", label: t("tool.failed") }
            : { tone: "ok", label: t("tool.ok") }
      }
      durationMs={item.durationMs ?? 0}
    >
      <Stack gap={8}>
        <Pre>{pretty(item.input)}</Pre>
        {!pending && item.output && <Pre>{item.output}</Pre>}
      </Stack>
    </TraceRow>
  );
}
