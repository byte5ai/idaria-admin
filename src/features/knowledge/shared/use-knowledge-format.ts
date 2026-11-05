"use client";

import { useFormatter, useTranslations } from "next-intl";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function parse(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Dates, relative times and numbers as the boards write them. */
export function useKnowledgeFormat() {
  const format = useFormatter();
  const t = useTranslations("knowledge");

  const dateTime = (iso: string | null | undefined): string => {
    const date = parse(iso);
    if (!date) return iso ?? "";
    return format.dateTime(date, { dateStyle: "medium", timeStyle: "short" });
  };

  const shortDate = (iso: string | null | undefined): string => {
    const date = parse(iso);
    if (!date) return iso ?? "";
    return format.dateTime(date, { day: "2-digit", month: "2-digit" });
  };

  const relative = (iso: string | null | undefined): string => {
    const date = parse(iso);
    if (!date) return iso ?? "";
    const age = Date.now() - date.getTime();
    if (age < MINUTE) return t("time.now");
    if (age < HOUR) {
      return t("time.minutes_ago", { count: Math.floor(age / MINUTE) });
    }
    if (age < DAY) {
      return t("time.hours_ago", { count: Math.floor(age / HOUR) });
    }
    if (age < 2 * DAY) return t("time.yesterday");
    return shortDate(iso);
  };

  const count = (value: number): string => format.number(value);

  const decimal = (value: number, digits = 2): string =>
    format.number(value, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });

  const seconds = (ms: number): string =>
    t("time.seconds", { value: decimal(ms / 1000, 1) });

  return { dateTime, shortDate, relative, count, decimal, seconds };
}
