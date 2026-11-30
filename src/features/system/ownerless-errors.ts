import { ApiError } from "@/lib/core/api";

/** Message key (under `system_purge`) for a failed list or delete. */
export function ownerlessErrorKey(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409) return "ownerless.error_has_owners";
    if (error.status === 404) return "ownerless.error_not_found";
    if (error.status === 401 || error.status === 403) {
      return "ownerless.error_forbidden";
    }
  }
  return "ownerless.error_generic";
}
