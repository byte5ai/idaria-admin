"use client";

import { useEffect, useState } from "react";

/** Keeps a dialog on screen for `exitMs` after `open` drops, for its exit. */
export function useExitPresence(open: boolean, exitMs: number) {
  const [leaving, setLeaving] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    setLeaving(!open && exitMs > 0);
  }

  useEffect(() => {
    if (!leaving) return undefined;
    const timer = window.setTimeout(() => setLeaving(false), exitMs);
    return () => window.clearTimeout(timer);
  }, [leaving, exitMs]);

  return open || leaving;
}
