"use client";

import { useEffect } from "react";

/**
 * Opens a `ConfirmAction` from code instead of from its trigger, for a
 * confirmation that only a failed request calls for.
 */
export function ArmOn({
  armed,
  start,
  onArmed,
}: {
  armed: boolean;
  start: () => void;
  onArmed: () => void;
}) {
  useEffect(() => {
    if (!armed) return;
    start();
    onArmed();
  }, [armed, start, onArmed]);
  return null;
}
