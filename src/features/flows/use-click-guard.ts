"use client";

import { useCallback, useRef } from "react";

/** Drops a second click within 600 ms, so one intent never acts twice. */
export function useClickGuard(): () => boolean {
  const last = useRef(0);
  return useCallback(() => {
    const now = Date.now();
    if (now - last.current < 600) return false;
    last.current = now;
    return true;
  }, []);
}
