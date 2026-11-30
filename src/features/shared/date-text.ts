import type { useFormatter } from "next-intl";

/** `30.11.26, 14:05`; the raw value when it is not a date. */
export function shortDateTime(
  iso: string,
  format: ReturnType<typeof useFormatter>,
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return format.dateTime(date, { dateStyle: "short", timeStyle: "short" });
}
