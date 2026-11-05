export type DurationUnit = "minutes" | "hours" | "days" | "weeks";

export const DURATION_UNITS: readonly DurationUnit[] = [
  "minutes",
  "hours",
  "days",
  "weeks",
];

export function serializeDuration(amount: number, unit: DurationUnit): string {
  const value = Math.floor(amount);
  if (!Number.isFinite(value) || value <= 0) return "";
  if (unit === "minutes") return `PT${value}M`;
  if (unit === "hours") return `PT${value}H`;
  if (unit === "days") return `P${value}D`;
  return `P${value}W`;
}

/**
 * Only single-unit durations fit number + unit. Anything else returns null so
 * the field falls back to raw ISO-8601 and never truncates a stored value.
 */
export function parseDuration(
  iso: string,
): { amount: number; unit: DurationUnit } | null {
  const text = (iso ?? "").trim();
  const match = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(
    text,
  );
  if (!text || !match) return null;
  const [, weeks, days, hours, minutes] = match;
  const unit: DurationUnit | null = weeks
    ? "weeks"
    : days
      ? "days"
      : hours
        ? "hours"
        : minutes
          ? "minutes"
          : null;
  if (!unit) return null;
  const amount = Number(weeks ?? days ?? hours ?? minutes);
  return serializeDuration(amount, unit) === text ? { amount, unit } : null;
}
