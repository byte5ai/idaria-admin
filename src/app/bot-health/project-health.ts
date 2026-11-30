import type {
  KgHealthDto,
  MiddlewareHealth,
  MiddlewareHealthDto,
} from "@/lib/core/platform-health";

/**
 * What `/bot-health` hands the browser out of the middleware's `/health`: the
 * same `MiddlewareHealth` shape the screens consume, with only the fields they
 * read filled in (`version`, `checks.database`, the `kg` block).
 */
export type HealthProjection = MiddlewareHealth;

const isString = (value: unknown): value is string => typeof value === "string";

function projectKg(kg: MiddlewareHealthDto["kg"]): KgHealthDto | undefined {
  if (typeof kg !== "object" || kg === null) return undefined;
  return {
    backend: kg.backend,
    embeddings: kg.embeddings === true,
    semanticRecall: kg.semanticRecall === true,
    pool: kg.pool,
    warnings: Array.isArray(kg.warnings) ? kg.warnings.filter(isString) : [],
  };
}

/**
 * The session gate only decodes the cookie, so `/bot-health` is reachable with
 * any JWT-shaped value. It therefore forwards an allowlist of the fields the
 * platform and dashboard screens render, never the middleware's full body
 * (channel posture, disclosure, build details, future additions).
 */
export function projectHealth(health: MiddlewareHealth): HealthProjection {
  if (!health.reachable) return { reachable: false };
  const { version, checks } = health.body;
  const kg = projectKg(health.body.kg);
  return {
    reachable: true,
    body: {
      ...(isString(version) ? { version } : {}),
      ...(checks ? { checks: { database: checks.database } } : {}),
      ...(kg ? { kg } : {}),
    },
  };
}
