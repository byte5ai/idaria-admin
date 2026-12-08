"use client";

import { useTranslations } from "next-intl";

import type { CodedMessage } from "./api";

/** Validation codes with their own text; others show the kernel's message. */
const TRANSLATED = new Set([
  "invalid_cron_timezone",
  "conflicting_cron_timezone",
]);

export function useCodedText(): (item: CodedMessage) => string {
  const t = useTranslations("workflows");
  return (item) =>
    TRANSLATED.has(item.code)
      ? t(`validation_code.${item.code}`)
      : item.message;
}
