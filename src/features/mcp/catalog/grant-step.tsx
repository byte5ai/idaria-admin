"use client";

import { useTranslations } from "next-intl";

import {
  Button,
  Hint,
  InlineNotice,
  Skeleton,
  Stack,
  Status,
  Table,
  TableScroll,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { ApiError } from "@/lib/core/api";
import type { Resource } from "@/lib/use-resource";

import { McpError } from "../mcp-error";
import {
  type CatalogEntry,
  type CatalogServer,
  grantedTools,
  type PluginMcpGrants,
  requestedTools,
  setMcpServerPluginOnly,
  setPluginMcpTools,
} from "./catalog-api";

export function pluginMissing(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

/** True when the plugin already holds every tool it asks for on the server. */
export function grantComplete(
  entry: CatalogEntry,
  server: CatalogServer,
  grants: PluginMcpGrants | undefined,
): boolean {
  const wanted = requestedTools(grants, entry.catalogId);
  const held = new Set(grantedTools(grants, server.id));
  return wanted.length > 0 && wanted.every((tool) => held.has(tool));
}

/**
 * True when the grant can be written: without a plugin there is nothing to
 * list; with one, its grants must be loaded and name at least one tool. An
 * empty list would REVOKE the plugin's tools on the server, never grant them.
 */
export function canGrant(
  entry: CatalogEntry,
  grants: PluginMcpGrants | undefined,
): boolean {
  if (!entry.plugin) return true;
  return (
    grants !== undefined && requestedTools(grants, entry.catalogId).length > 0
  );
}

/**
 * Reserves the server for plugins when the catalog recommends it, then grants
 * the plugin exactly the tools it declared. A 409 names who would lose access.
 * Refuses before writing anything when there is no tool to grant.
 */
export async function grantPlugin(
  entry: CatalogEntry,
  server: CatalogServer,
  grants: PluginMcpGrants | undefined,
): Promise<void> {
  if (!canGrant(entry, grants)) {
    throw new Error(
      "no tool to grant: the plugin's declared tools are not loaded or empty",
    );
  }
  if (entry.recommendedAccess === "plugin_only" && server.pluginOnly !== true) {
    await setMcpServerPluginOnly(server.id, true);
  }
  if (!entry.plugin) return;
  const tools = requestedTools(grants, entry.catalogId);
  await setPluginMcpTools(entry.plugin, [{ server_id: server.id, tools }]);
}

function toolSplit(entry: CatalogEntry, tools: readonly string[]) {
  const writing = new Set(entry.tools.write);
  const read = new Set(entry.tools.read);
  // A tool listed in neither counts as writing (ADR 0418).
  const write = tools.filter((tool) => writing.has(tool) || !read.has(tool));
  return { read: tools.length - write.length, write: write.length };
}

export function GrantStep({
  entry,
  server,
  grants,
  pluginName,
}: {
  entry: CatalogEntry;
  server: CatalogServer;
  grants: Resource<PluginMcpGrants> | null;
  /** Display name from the store; the id only while it loads or fails. */
  pluginName?: string;
}) {
  const t = useTranslations("mcp");
  const reserved =
    entry.recommendedAccess === "plugin_only" || server.pluginOnly === true;

  if (grants?.loading && !grants.data) return <Skeleton height={160} />;
  if (entry.plugin && grants && !grants.data && pluginMissing(grants.error)) {
    return (
      <InlineNotice
        tone="warn"
        title={t("catalog.plugin_missing", { plugin: entry.plugin })}
        actions={
          <Button
            size={32}
            icon="arrow-right"
            href={`/capabilities/plugins/${encodeURIComponent(entry.plugin)}`}
          >
            {t("catalog.plugin_open")}
          </Button>
        }
      >
        {t("catalog.plugin_missing_next")}
      </InlineNotice>
    );
  }
  if (grants && !grants.data) {
    return (
      <McpError error={grants.error} onRetry={() => void grants.reload()} />
    );
  }

  const wanted = requestedTools(grants?.data, entry.catalogId);
  const split = toolSplit(entry, wanted);
  const done = grantComplete(entry, server, grants?.data);
  return (
    <Stack gap={12}>
      <TableScroll>
        <Table rowHeight={44}>
          <thead>
            <tr>
              <Th>{t("catalog.grant_who")}</Th>
              <Th>{t("catalog.grant_access")}</Th>
              <Th className="w-160">{t("catalog.grant_state")}</Th>
            </tr>
          </thead>
          <tbody>
            {entry.plugin && (
              <Tr>
                <Td strong>
                  {t("catalog.grant_plugin", {
                    plugin: pluginName ?? entry.plugin,
                  })}
                </Td>
                <Td>
                  {wanted.length > 0
                    ? t("catalog.grant_plugin_tools", {
                        count: wanted.length,
                        read: split.read,
                        write: split.write,
                      })
                    : t("catalog.grant_plugin_none")}
                </Td>
                <Td>
                  <Status tone={done ? "ok" : "neutral"}>
                    {t(done ? "catalog.granted" : "catalog.proposed")}
                  </Status>
                </Td>
              </Tr>
            )}
            <Tr muted={reserved}>
              <Td strong>{t("catalog.grant_agents")}</Td>
              <Td>
                {reserved
                  ? t("catalog.grant_agents_none")
                  : t("catalog.grant_agents_open")}
              </Td>
              <Td>
                <Hint>
                  {t(reserved ? "catalog.locked" : "catalog.grant_by_agent")}
                </Hint>
              </Td>
            </Tr>
            <Tr muted={reserved}>
              <Td strong>
                {t("catalog.grant_steps")}{" "}
                <span className="font-mono">{`mcp:${entry.catalogId}:*`}</span>
              </Td>
              <Td>
                {reserved ? t("catalog.none") : t("catalog.grant_steps_open")}
              </Td>
              <Td>
                <Hint>{reserved ? t("catalog.locked") : ""}</Hint>
              </Td>
            </Tr>
          </tbody>
        </Table>
      </TableScroll>
      {!entry.plugin && <Hint>{t("catalog.no_plugin")}</Hint>}
    </Stack>
  );
}
