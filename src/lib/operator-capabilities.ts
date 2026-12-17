/**
 * ADR 0398 (core #2464) — which Microsoft features this instance has
 * (`GET /api/v1/operator/capabilities`).
 *
 * The Directory, the tenant Teams sign-in, the Teams identity of an agent and
 * the Entra hints come from different plugins. The shell loads this summary
 * once and gates nav entries, tabs and sections on it, instead of every screen
 * asking its own route and rendering the refusal as a warning.
 *
 * A kernel without the route (before v0.269) answers 404. The flags then come
 * from the installed plugins and the active sign-in providers, so nothing
 * speaks of a plugin that is not there.
 *
 * Fail open: `null` means "not known" (network, 5xx), and every flag reads as
 * present then, so an outage does not hide a working feature. The flags gate presentation
 * only; each kernel route keeps its own check.
 *
 * Fetched like `core/navigation.ts`: server-side from the admin layout with the
 * session cookie forwarded, client-side through `/bot-api`.
 */

import { cache } from "react";

export const CAPABILITY_KEYS = [
  "teamsChannel",
  "teamsProvisioner",
  "teamsSignIn",
  "entraDirectory",
  "entraSignIn",
] as const;

export type CapabilityKey = (typeof CAPABILITY_KEYS)[number];

export type OperatorCapabilities = Readonly<Record<CapabilityKey, boolean>>;

function botApi(path: string): string {
  if (typeof window !== "undefined") return `/bot-api${path}`;
  const base = process.env["MIDDLEWARE_URL"] ?? "http://localhost:3979";
  return `${base}/api${path}`;
}

async function forwardCookieHeader(): Promise<Record<string, string>> {
  if (typeof window !== "undefined") return {};
  const mod = await import("next/headers").catch(() => null);
  if (!mod) return {};
  const jar = await mod.cookies().catch(() => null);
  const cookieHeader = jar
    ?.getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");
  return cookieHeader ? { cookie: cookieHeader } : {};
}

/**
 * Defensive parse: anything but an object of five booleans is "not known".
 * A partial answer is not trusted flag by flag, because a missing flag would
 * otherwise read as "absent" and hide a feature.
 */
export function parseCapabilities(
  payload: unknown,
): OperatorCapabilities | null {
  if (typeof payload !== "object" || payload === null) return null;
  const raw = (payload as { capabilities?: unknown }).capabilities;
  if (typeof raw !== "object" || raw === null) return null;
  const record = raw as Record<string, unknown>;
  if (!CAPABILITY_KEYS.every((key) => typeof record[key] === "boolean")) {
    return null;
  }
  return Object.fromEntries(
    CAPABILITY_KEYS.map((key) => [key, record[key] as boolean]),
  ) as OperatorCapabilities;
}

/** Whether a feature may be shown; unknown capabilities fail open. */
export function hasCapability(
  capabilities: OperatorCapabilities | null,
  key: CapabilityKey,
): boolean {
  return capabilities === null ? true : capabilities[key];
}

/** Same bound as the nav lookup: this runs in the layout of every page. */
const CAPABILITIES_FETCH_TIMEOUT_MS = 2_000;

async function getBody(path: string): Promise<{
  status: number;
  body: unknown;
} | null> {
  const res = await fetch(botApi(path), {
    headers: await forwardCookieHeader(),
    cache: "no-store",
    signal: AbortSignal.timeout(CAPABILITIES_FETCH_TIMEOUT_MS),
  }).catch(() => null);
  if (!res) return null;
  return {
    status: res.status,
    body: res.ok ? ((await res.json().catch(() => null)) as unknown) : null,
  };
}

const TEAMS_CHANNEL_PLUGIN = "@idaria/channel-teams";
const MICROSOFT_365_PLUGIN = "@idaria/integration-microsoft365";
const INSTALLED_STATES: readonly unknown[] = ["installed", "update-available"];

function listOf(
  payload: unknown,
  key: string,
): Record<string, unknown>[] | null {
  if (typeof payload !== "object" || payload === null) return null;
  const list = (payload as Record<string, unknown>)[key];
  if (!Array.isArray(list)) return null;
  return list.filter(
    (item): item is Record<string, unknown> =>
      typeof item === "object" && item !== null,
  );
}

/**
 * The flags as the plugin catalogue and the sign-in providers show them, for a
 * kernel without the summary. `null` when either list is not readable.
 */
export function deriveCapabilities(
  store: unknown,
  auth: unknown,
): OperatorCapabilities | null {
  const plugins = listOf(store, "items");
  const providers = listOf(auth, "providers");
  if (!plugins || !providers) return null;
  const installed = (id: string) =>
    plugins.some(
      (plugin) =>
        plugin["id"] === id &&
        INSTALLED_STATES.includes(plugin["install_state"]),
    );
  const teamsChannel = installed(TEAMS_CHANNEL_PLUGIN);
  const teamsProvisioner = installed(MICROSOFT_365_PLUGIN);
  return {
    teamsChannel,
    teamsProvisioner,
    teamsSignIn: teamsProvisioner,
    // The Teams channel plugin is the source of the directory.
    entraDirectory: teamsChannel,
    entraSignIn: providers.some((provider) => provider["id"] === "entra"),
  };
}

/** Never throws: every failure is `null` (not known). */
export const fetchOperatorCapabilities: () => Promise<OperatorCapabilities | null> =
  cache(async (): Promise<OperatorCapabilities | null> => {
    const summary = await getBody("/v1/operator/capabilities");
    if (summary?.status !== 404) return parseCapabilities(summary?.body);
    const [store, auth] = await Promise.all([
      getBody("/v1/store/plugins"),
      getBody("/v1/auth/providers"),
    ]);
    return deriveCapabilities(store?.body, auth?.body);
  });
