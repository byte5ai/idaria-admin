import type { CatalogServer } from "./catalog-api";

export type McpDeepLink = {
  /** Catalog entry whose wizard opens. */
  catalogId: string | null;
  /** „Anmelden“ instead of „Dienst“. */
  atAuth: boolean;
  /** The server itself: its detail without a wizard, or exactly the server
   *  the wizard works on at „Anmelden“. */
  serverId: string | null;
  /** `?server=` named a server the loaded list does not have. */
  missingServer: string | null;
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
  const none = { catalogId: null, atAuth: false, serverId: null };
  if (params.connect) {
    return {
      catalogId: params.connect,
      atAuth,
      serverId: null,
      missingServer: null,
    };
  }
  if (!params.server) return { ...none, missingServer: null };
  const server = servers?.find((item) => item.id === params.server);
  if (atAuth && server?.catalogId) {
    return {
      catalogId: server.catalogId,
      atAuth: true,
      serverId: server.id,
      missingServer: null,
    };
  }
  // Unknown until the list answers; a missing server opens nothing.
  if (!server) {
    return { ...none, missingServer: servers ? params.server : null };
  }
  return { ...none, serverId: server.id, missingServer: null };
}
