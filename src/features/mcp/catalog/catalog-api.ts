/**
 * ADR 0418 — curated MCP catalog, connect from the catalog, catalog test and
 * plugin grants with a tool list. Every refusal is the kernel's; the UI only
 * shows it.
 */
import type { McpServerNode } from "@/lib/core/agent-builder";
import { callJson } from "@/lib/core/agents";

export type CatalogAuth = { kind: "oauth"; issuer: string } | { kind: "none" };

export type CatalogEntry = {
  catalogId: string;
  name: string;
  serverName: string;
  description: string | null;
  endpoint: string;
  aliases: string[];
  vendor: string | null;
  vendorVerified: boolean;
  auth: CatalogAuth;
  recommendedDelegation: "service" | "per_user";
  recommendedAccess: "plugin_only" | "open";
  tools: { read: string[]; write: string[] };
  testTools: string[];
  plugin: string | null;
  source: "catalog" | "registry";
  registry: string;
};

export type CatalogCheck = { check: string; ok: boolean; detail?: string };

export type CatalogVerification = {
  verdict: "verified" | "mismatch" | "unavailable";
  checks: CatalogCheck[];
  clientRegistration?: "cimd" | "dcr";
};

export type CatalogListing =
  | { status: "ok"; entries: CatalogEntry[]; unavailableSources: string[] }
  | {
      status: "no_catalog_source" | "catalog_unavailable";
      reason?: string;
      entries: [];
    };

/** A server node with the ADR 0418 fields; absent on older kernels. */
export type CatalogServer = McpServerNode & {
  catalogId?: string | null;
  pluginOnly?: boolean;
};

const OPERATOR = "/v1/operator";

export function searchMcpCatalog(query: string): Promise<CatalogListing> {
  const q = query.trim();
  return callJson<CatalogListing>(
    `${OPERATOR}/mcp-catalog${q ? `?q=${encodeURIComponent(q)}` : ""}`,
  );
}

export type VerifiedEntry = CatalogVerification & {
  catalogId: string;
  entry: CatalogEntry;
};

export function verifyCatalogEntry(catalogId: string): Promise<VerifiedEntry> {
  return callJson(
    `${OPERATOR}/mcp-catalog/${encodeURIComponent(catalogId)}/verify`,
  );
}

export function connectFromCatalog(
  catalogId: string,
): Promise<
  CatalogVerification & { server: CatalogServer; entry: CatalogEntry }
> {
  return callJson(`${OPERATOR}/mcp-servers/from-catalog`, {
    method: "POST",
    body: JSON.stringify({ catalogId }),
  });
}

export function setMcpServerPluginOnly(
  serverId: string,
  pluginOnly: boolean,
): Promise<CatalogServer> {
  return callJson(
    `${OPERATOR}/mcp-servers/${encodeURIComponent(serverId)}/plugin-only`,
    { method: "PUT", body: JSON.stringify({ pluginOnly }) },
  );
}

export type CatalogTestResult = {
  serverId: string;
  toolName: string;
  result: string;
  ok: boolean;
  status: string;
  durationMs: number;
};

/** Calls one reading test tool of the catalog entry; never a writing one. */
export function testCatalogTool(
  serverId: string,
  toolName: string,
): Promise<CatalogTestResult> {
  return callJson(
    `${OPERATOR}/mcp-servers/${encodeURIComponent(serverId)}/catalog-test`,
    { method: "POST", body: JSON.stringify({ toolName }) },
  );
}

export type PluginMcpGrants = {
  /** What the plugin's manifest declares (`declared` in the kernel's view). */
  declared?: {
    mcp_dependencies?: { catalog_id: string; tools: string[] }[];
  };
  granted?: {
    mcp_tools?: { server_id: string; catalog_id: string; tools: string[] }[];
  };
};

const grantsPath = (pluginId: string) =>
  `/v1/admin/runtime/installed/${encodeURIComponent(pluginId)}/grants`;

export function getPluginMcpGrants(pluginId: string): Promise<PluginMcpGrants> {
  return callJson(grantsPath(pluginId));
}

/** The full tool list per named server; servers not named keep theirs. */
export function setPluginMcpTools(
  pluginId: string,
  grants: { server_id: string; tools: string[] }[],
): Promise<PluginMcpGrants> {
  return callJson(grantsPath(pluginId), {
    method: "PUT",
    body: JSON.stringify({ mcp_tools: grants }),
  });
}

/** True when the catalog vouches for the entry and its metadata checked out. */
export function isCatalogVerified(
  entry: Pick<CatalogEntry, "source">,
  verdict: CatalogVerification["verdict"] | undefined,
): boolean {
  return entry.source === "catalog" && verdict === "verified";
}

/** Tools the plugin asks for on this catalog entry. */
export function requestedTools(
  grants: PluginMcpGrants | undefined,
  catalogId: string,
): string[] {
  return (
    grants?.declared?.mcp_dependencies?.find(
      (dependency) => dependency.catalog_id === catalogId,
    )?.tools ?? []
  );
}

/** Tools the plugin holds on this server. */
export function grantedTools(
  grants: PluginMcpGrants | undefined,
  serverId: string,
): string[] {
  return (
    grants?.granted?.mcp_tools?.find((grant) => grant.server_id === serverId)
      ?.tools ?? []
  );
}
