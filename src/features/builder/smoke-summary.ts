import { isSmokeToolFailure } from "@/lib/core/builder-types";

import type { SmokeState, SmokeToolResult } from "./workspace-context";

/** What a passed smoke run says, as catalog keys under `builder.smoke`. */
export type SmokeOkSummary = {
  key: "ok_no_tools" | "ok_writes_skipped" | "ok";
  /** Tools the headline counts. */
  count: number;
  /** Write tools the smoke did not call (ADR-0232). */
  skipped: number;
  /** Tools whose upstream refused the stub credentials: reached, not broken. */
  authRejected: number;
};

/**
 * ADR-0232 — `skipped` and `auth_rejected` pass the smoke, but they are no
 * plain „ok“: the headline counts only the tools that ran cleanly and names
 * the others on their own.
 */
export function smokeOkSummary(smoke: SmokeState): SmokeOkSummary {
  const results = smoke.results ?? [];
  const skipped = results.filter(
    (result) => result.status === "skipped",
  ).length;
  const authRejected = results.filter(
    (result) => result.status === "auth_rejected",
  ).length;
  if (smoke.reason === "no_tools") {
    return { key: "ok_no_tools", count: 0, skipped, authRejected };
  }
  if (smoke.reason === "writes_skipped") {
    return {
      key: "ok_writes_skipped",
      count: results.length,
      skipped,
      authRejected,
    };
  }
  return {
    key: "ok",
    count: results.length - skipped - authRejected,
    skipped,
    authRejected,
  };
}

/** One tool's result, as a catalog key under `builder.smoke_tool`. */
export function smokeToolOutcome(status: SmokeToolResult["status"]) {
  switch (status) {
    case "ok":
    case "auth_rejected":
    case "skipped":
      return status;
    default:
      return "failed";
  }
}

export function failedSmokeTools(smoke: SmokeState) {
  return (smoke.results ?? []).filter((result) =>
    isSmokeToolFailure(result.status),
  );
}
