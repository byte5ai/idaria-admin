import type { useFormatter } from "next-intl";

/** `03.11. 10:44:02`; the year only when it is not the current one. */
export function dayTimeText(
  iso: string,
  format: ReturnType<typeof useFormatter>,
  now: Date,
): string {
  const date = new Date(iso);
  const sameYear = date.getFullYear() === now.getFullYear();
  const day = format.dateTime(date, {
    day: "2-digit",
    month: "2-digit",
    ...(sameYear ? {} : { year: "numeric" }),
  });
  const time = format.dateTime(date, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  return `${day} ${time}`;
}

/** `10:41:07` today, otherwise `dayTimeText`. */
export function timeText(
  iso: string,
  format: ReturnType<typeof useFormatter>,
  now: Date,
): string {
  const date = new Date(iso);
  return date.toDateString() === now.toDateString()
    ? format.dateTime(date, {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : dayTimeText(iso, format, now);
}
