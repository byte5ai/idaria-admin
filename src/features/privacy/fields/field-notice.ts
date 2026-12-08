import { ApiError } from "@/lib/core/api";

import { conflictEntry, isOverridable } from "./api";

/** What a row says after a decision or a refused one. */
export type Notice =
  | { kind: "saved" | "overridden"; entry: string }
  | {
      kind:
        | "stale"
        | "gone"
        | "invalid"
        | "not_allowed"
        | "overridable"
        | "override_not_applicable";
    }
  | { kind: "legacy"; entry: string }
  | { kind: "error"; error: unknown };

/** The notice for a refused decision. Every kind except `error` is a
 *  changed list: the screen reloads it. */
export function noticeOf(error: unknown): Notice {
  if (!(error instanceof ApiError)) return { kind: "error", error };
  if (error.status === 404) return { kind: "gone" };
  if (error.status !== 409) return { kind: "error", error };
  if (error.code === "covered_by_legacy") {
    return { kind: "legacy", entry: conflictEntry(error) };
  }
  if (error.code === "invalid_field") return { kind: "invalid" };
  if (isOverridable(error)) return { kind: "overridable" };
  if (error.code === "override_not_applicable") {
    return { kind: "override_not_applicable" };
  }
  if (error.code === "action_not_allowed") return { kind: "not_allowed" };
  return { kind: "stale" };
}
