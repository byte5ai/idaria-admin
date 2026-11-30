import type { useFormatter } from "next-intl";

type DateFormatter = Pick<ReturnType<typeof useFormatter>, "dateTime">;

/** A time in the routine's own zone; the zone is named beside it in the UI. */
export function formatInZone(
  iso: string,
  timeZone: string | undefined,
  format: DateFormatter,
): string {
  try {
    return format.dateTime(new Date(iso), {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: timeZone ?? "UTC",
    });
  } catch {
    // An unknown zone name must not blank the row; the raw instant still says when.
    return iso;
  }
}

/** The ledger currency (ADR 0088): costs are USD, never converted. */
export const COST_FORMAT = {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 4,
} as const;

/** Runs per page of the history; a full page means there may be an older one. */
export const HISTORY_PAGE = 10;

export function hasOlderRuns(lastPageSize: number): boolean {
  return lastPageSize >= HISTORY_PAGE;
}
