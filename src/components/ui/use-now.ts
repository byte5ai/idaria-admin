"use client";

import { useEffect, useState } from "react";

/**
 * Ticking clock for counters. `null` until mounted, so server and first client
 * render agree.
 */
export function useNow(intervalMs = 1000, active = true): number | null {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    if (!active) return undefined;
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, intervalMs);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [active, intervalMs]);

  return now;
}

/** `m:ss`, the clock format of all counters in the design. */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}
