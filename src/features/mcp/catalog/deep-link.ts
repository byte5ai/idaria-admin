import type { CatalogServer } from "./catalog-api";

export type McpDeepLink = {
  /** Catalog entry whose wizard opens. */
  catalogId: string | null;
  /** „Anmelden“ instead of „Dienst“. */
  atAuth: boolean;
  /** Server whose detail opens when no wizard applies. */
  serverId: string | null;
};

/**
 * ADR 0418 — `/capabilities/mcp` links:
 * `?connect=<catalogId>[&step=auth]` opens the wizard of a catalog entry;
 * `?server=<id>&step=auth` (the incident jump) opens it at „Anmelden“ when
 * the server came from the catalog, else the server itself;
 * `?server=<id>` opens the server.
 */
export function resolveMcpDeepLink(
  params: {
    connect: string | null;
    server: string | null;
    step: string | null;
  },
  servers: readonly CatalogServer[] | undefined,
): McpDeepLink {
  const atAuth = params.step === "auth";
  if (params.connect) {
    return { catalogId: params.connect, atAuth, serverId: null };
  }
  if (!params.server) return { catalogId: null, atAuth: false, serverId: null };
  const server = servers?.find((item) => item.id === params.server);
  if (atAuth && server?.catalogId) {
    return { catalogId: server.catalogId, atAuth: true, serverId: null };
  }
  // Unknown until the list answers; a missing server opens nothing.
  return {
    catalogId: null,
    atAuth: false,
    serverId: server ? server.id : null,
  };
}
