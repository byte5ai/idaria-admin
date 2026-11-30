import type { ConductorWebhookEndpoint } from "@/lib/core/api";

/** The superseded secret still verifies while the grace window lies ahead. */
export function isInGraceWindow(
  endpoint: Pick<ConductorWebhookEndpoint, "secretPreviousUntil">,
  now: number | null,
): boolean {
  if (endpoint.secretPreviousUntil === null || now === null) return false;
  return new Date(endpoint.secretPreviousUntil).getTime() > now;
}
