/**
 * The operator's answer to `broad_reach_confirmation_required`, as a write
 * carries it. `false`: not confirmed, the kernel may ask. An object: confirmed,
 * with the `confirmToken` of the refusal that was shown, so the kernel can
 * tell whether what it would do now is still what the operator saw. `true`
 * confirms without a token (a kernel that sends none).
 */
export type BroadReachConfirmation = boolean | { token?: string };

/** The fields a confirmed write adds to its body; none while unconfirmed. */
export function confirmationFields(
  confirmation: BroadReachConfirmation | undefined,
): { confirmBroadReach?: true; confirmToken?: string } {
  if (!confirmation) return {};
  const token = confirmation === true ? undefined : confirmation.token;
  return {
    confirmBroadReach: true,
    ...(token !== undefined ? { confirmToken: token } : {}),
  };
}
