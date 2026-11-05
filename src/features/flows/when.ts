"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useCallback } from "react";

type Format = ReturnType<typeof useFormatter>;

function dayOf(format: Format, value: Date): string {
  return format.dateTime(value, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/** „heute 09:00“, „gestern 17:12“, „03.11. 07:00“. */
export function useWhen(namespace = "workflows") {
  const format = useFormatter();
  const t = useTranslations(namespace);
  return useCallback(
    (iso: string | null | undefined, plainToday = false): string => {
      if (!iso) return "–";
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return iso;
      const time = format.dateTime(date, {
        hour: "2-digit",
        minute: "2-digit",
      });
      const now = new Date();
      const yesterday = new Date(now.getTime() - 86_400_000);
      if (dayOf(format, date) === dayOf(format, now)) {
        return plainToday ? time : t("when.today", { time });
      }
      if (dayOf(format, date) === dayOf(format, yesterday)) {
        return t("when.yesterday", { time });
      }
      const day = format.dateTime(date, { day: "2-digit", month: "2-digit" });
      return t("when.date", { day, time });
    },
    [format, t],
  );
}

/** „heute“, „gestern“, „am 03.11.“: the day alone, for a running sentence. */
export function useDay(namespace = "workflows") {
  const format = useFormatter();
  const t = useTranslations(namespace);
  return useCallback(
    (iso: string): string => {
      const date = new Date(iso);
      const now = new Date();
      const yesterday = new Date(now.getTime() - 86_400_000);
      if (dayOf(format, date) === dayOf(format, now)) {
        return t("when.day_today");
      }
      if (dayOf(format, date) === dayOf(format, yesterday)) {
        return t("when.day_yesterday");
      }
      const day = format.dateTime(date, { day: "2-digit", month: "2-digit" });
      return t("when.day_date", { day });
    },
    [format, t],
  );
}
