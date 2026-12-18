import type { ProfileApplyOutcome } from "@/lib/core/profile-types";

/** "Later" and "Done" close the dialog for this tab. */
const DISMISSED_KEY = "plugins-profiles-dismissed";
/**
 * An applied profile closes it for this browser. The kernel only shows an
 * apply through plugins with an administrator origin, and a profile without
 * plugins leaves none.
 */
const APPLIED_KEY = "idaria.plugins.profile-applied";

function read(storage: () => Storage, key: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return storage().getItem(key) === "1";
  } catch {
    return false;
  }
}

function write(storage: () => Storage, key: string): void {
  try {
    storage().setItem(key, "1");
  } catch {
    // Without storage the dialog simply returns on the next visit.
  }
}

export function readProfilesDismissed(): boolean {
  return (
    read(() => window.sessionStorage, DISMISSED_KEY) ||
    read(() => window.localStorage, APPLIED_KEY)
  );
}

export function storeProfilesDismissed(): void {
  write(() => window.sessionStorage, DISMISSED_KEY);
}

/** A run with failures is not remembered, so the dialog offers a retry. */
export function storeProfileApplied(outcome: ProfileApplyOutcome): void {
  if (outcome.errored.length > 0) return;
  write(() => window.localStorage, APPLIED_KEY);
}
