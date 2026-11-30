import {
  fetchMiddlewareHealth,
  type MiddlewareHealth,
} from "@/lib/core/platform-health";

import { projectHealth } from "./project-health";

export type HealthSnapshot = {
  health: MiddlewareHealth;
  instanceName: string | null;
};

/** The instance label of the pairing descriptor. Never rejects. */
async function readInstanceName(): Promise<string | null> {
  const base = process.env["MIDDLEWARE_URL"] ?? "http://localhost:3979";
  return fetch(`${base}/.well-known/idaria-ui`, {
    headers: { accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(3_000),
  })
    .then((res) => res.json() as Promise<{ name?: unknown }>)
    .then((body) => (typeof body.name === "string" ? body.name : null))
    .catch(() => null);
}

/**
 * The middleware's `/health` lives outside its `/api` mount, so the browser
 * cannot reach it through `/bot-api`. This hop reads it server-side and still
 * answers during an outage, which is when the screens need it most. Only the
 * fields the screens read leave this hop (`project-health.ts`).
 */
export async function GET(): Promise<Response> {
  const [health, instanceName] = await Promise.all([
    fetchMiddlewareHealth(),
    readInstanceName(),
  ]);
  const snapshot: HealthSnapshot = {
    health: projectHealth(health),
    instanceName,
  };
  return Response.json(snapshot, {
    headers: { "cache-control": "no-store" },
  });
}
