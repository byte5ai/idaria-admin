"use client";

import { useTranslations } from "next-intl";

import { Status } from "@/components/ui";

import { smokeToolOutcome } from "./smoke-summary";
import type { SmokeToolResult } from "./workspace-context";

const TONE = {
  ok: "ok",
  failed: "down",
  auth_rejected: "rest",
  skipped: "rest",
} as const;

/** One tool's smoke result, the same words wherever tools are listed. */
export function SmokeToolStatus({
  result,
  size,
}: {
  result: SmokeToolResult;
  size?: 12;
}) {
  const t = useTranslations("builder.smoke_tool");
  const outcome = smokeToolOutcome(result.status);
  return (
    <Status tone={TONE[outcome]} {...(size ? { size } : {})}>
      {t(outcome)}
    </Status>
  );
}
