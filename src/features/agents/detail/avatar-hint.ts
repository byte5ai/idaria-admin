/**
 * #54 (ADR 0398 in the core) — the picture becomes the icon of the agent's
 * Teams package only with the Microsoft 365 connector (`teamsProvisioner`).
 * Without it the hint names the file rules alone. A summary that is not known
 * reads as present (fail open), so an older kernel keeps the Teams hint.
 */
export function avatarHintKey(
  teamsIdentity: boolean,
): "identity.avatar_hint" | "identity.avatar_hint_plain" {
  return teamsIdentity ? "identity.avatar_hint" : "identity.avatar_hint_plain";
}
