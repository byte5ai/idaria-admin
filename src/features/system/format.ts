"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useCallback } from "react";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** „vor 3 h“, „in 5 min“. Same short form as the boards. */
export function useRelativeTime() {
  const t = useTranslations("system");
  return useCallback(
    (value: string | number | Date, now: number | null): string => {
      const at = new Date(value).getTime();
      if (Number.isNaN(at) || now === null) return "";
      const delta = at - now;
      const span = Math.abs(delta);
      const key = delta > 0 ? "time.in" : "time.ago";
      if (span < MINUTE) return t("time.just_now");
      if (span < HOUR) {
        return t(`${key}_minutes`, { count: Math.round(span / MINUTE) });
      }
      if (span < DAY) {
        return t(`${key}_hours`, { count: Math.round(span / HOUR) });
      }
      return t(`${key}_days`, { count: Math.round(span / DAY) });
    },
    [t],
  );
}

/** „heute 06:00“, otherwise date and time. */
export function useDayTime() {
  const t = useTranslations("system");
  const format = useFormatter();
  return useCallback(
    (
      value: string | number | Date,
      now: number | null,
      plainToday = false,
    ): string => {
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return String(value);
      const time = format.dateTime(date, { timeStyle: "short" });
      const day = format.dateTime(date, { dateStyle: "short" });
      if (now !== null) {
        const today = format.dateTime(new Date(now), { dateStyle: "short" });
        if (day === today) {
          return plainToday ? time : t("time.today", { time });
        }
      }
      return format.dateTime(date, { dateStyle: "medium", timeStyle: "short" });
    },
    [format, t],
  );
}

/** „412 KB“. */
export function useBytes() {
  const format = useFormatter();
  return useCallback(
    (bytes: number): string => {
      if (bytes < 1024) {
        return `${format.number(bytes)} B`;
      }
      const units = ["KB", "MB", "GB", "TB"];
      let value = bytes;
      let unit = -1;
      while (value >= 1024 && unit < units.length - 1) {
        value /= 1024;
        unit += 1;
      }
      const digits = value < 10 ? 1 : 0;
      return `${format.number(value, { maximumFractionDigits: digits })} ${units[unit]}`;
    },
    [format],
  );
}
