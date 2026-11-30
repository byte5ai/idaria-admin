import type { SandboxReaperBounds } from "@/lib/core/admin-sandboxes";

const MINUTES_PER_HOUR = 60;

export function defaultIdleHours(bounds: SandboxReaperBounds): string {
  return String(bounds.default_idle_minutes / MINUTES_PER_HOUR);
}

/**
 * The idle threshold in minutes, or `null` when the typed hours are no number
 * or outside the server's bounds (the server checks them again).
 */
export function idleMinutes(
  hours: string,
  bounds: SandboxReaperBounds,
): number | null {
  if (hours.trim() === "") return null;
  const minutes = Math.round(Number(hours) * MINUTES_PER_HOUR);
  if (!Number.isFinite(minutes)) return null;
  return minutes >= bounds.min_idle_minutes &&
    minutes <= bounds.max_idle_minutes
    ? minutes
    : null;
}
