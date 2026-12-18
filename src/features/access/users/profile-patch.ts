import type { AdminUser } from "@/lib/core/api";

export type ProfilePatch = {
  display_name?: string;
  status?: AdminUser["status"];
};

type ProfileState = Pick<AdminUser, "display_name" | "status">;

/**
 * Only what the admin changed against the account as the form loaded it.
 * A field left alone is not sent, so a save from an outdated form cannot
 * undo what someone else did to that field in the meantime (#106).
 */
export function profilePatch(
  loaded: ProfileState,
  form: { displayName: string; active: boolean },
): ProfilePatch {
  const patch: ProfilePatch = {};
  // The kernel trims the name; compare what it would store.
  const displayName = form.displayName.trim();
  if (displayName !== loaded.display_name) patch.display_name = displayName;
  const status = form.active ? "active" : "disabled";
  if (status !== loaded.status) patch.status = status;
  return patch;
}

/** A field this save did not send came back different from what was loaded. */
export function changedElsewhere(
  loaded: ProfileState,
  patch: ProfilePatch,
  saved: ProfileState,
): boolean {
  return (
    (patch.display_name === undefined &&
      saved.display_name !== loaded.display_name) ||
    (patch.status === undefined && saved.status !== loaded.status)
  );
}
