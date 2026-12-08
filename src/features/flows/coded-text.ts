"use client";

import { useTranslations } from "next-intl";

import type { CodedMessage } from "./api";
import { workflowTriggerText } from "./workflow-trigger-text";

type Translate = (key: string, values?: Record<string, string>) => string;

/**
 * The zone codes of Core #2565 in plain words, with trigger and zone read
 * from the kernel message. A message in another shape keeps its own text.
 */
export function zoneErrorText(item: CodedMessage, t: Translate): string | null {
  const { code, message } = item;
  if (code === "invalid_cron_timezone") {
    const notCron = /^(\S+) trigger '([^']+)' carries a time zone/.exec(
      message,
    );
    if (notCron) {
      return t("validation_code.timezone_not_cron", {
        kind: notCron[1] ?? "",
        trigger: notCron[2] ?? "",
      });
    }
    const unknown = /trigger '([^']+)' has unknown time zone '([^']*)'/.exec(
      message,
    );
    if (unknown) {
      return t("validation_code.invalid_cron_timezone", {
        trigger: unknown[1] ?? "",
        zone: unknown[2] ?? "",
      });
    }
  }
  if (code === "conflicting_cron_timezone") {
    const conflict =
      /trigger '([^']+)' repeats cron '([^']+)' with another time zone \('([^']+)' and '([^']+)'\)/.exec(
        message,
      );
    if (conflict) {
      return t("validation_code.conflicting_cron_timezone", {
        trigger: conflict[1] ?? "",
        cron: conflict[2] ?? "",
        first: conflict[3] ?? "",
        second: conflict[4] ?? "",
      });
    }
  }
  return null;
}

/** Validation text: our words where we have them, else the kernel's. */
export function useCodedText(): (item: CodedMessage) => string {
  const t = useTranslations("workflows");
  return (item) =>
    zoneErrorText(item, t) ?? workflowTriggerText(item, t) ?? item.message;
}
