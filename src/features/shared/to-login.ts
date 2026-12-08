/**
 * A 401 from a feature API goes to the login, never in a loop. Same rule as
 * `maybeNavigateToLogin` in `src/lib/core/api.ts`: only 401 (a 403 is a
 * refusal the page renders), never on the server, and never from /login or
 * /setup, where the bounce would loop.
 */
export function toLogin(status: number): void {
  if (typeof window === "undefined" || status !== 401) return;
  const { pathname } = window.location;
  if (pathname === "/login" || pathname === "/setup") return;
  const path = pathname + window.location.search;
  // A full load drops the stale session; the router would keep it.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/login?return=${encodeURIComponent(path)}`);
}
