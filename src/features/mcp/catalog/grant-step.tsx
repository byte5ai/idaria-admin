"use client";

import { useTranslations } from "next-intl";

import {
  Button,
  Code,
  Hint,
  InlineNotice,
  Row,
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
  type PluginAfterWrite,
  pluginAfterWrite,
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
 * The catalog vouches for the entry and wants the server for plugins only.
 * Without a plugin for the entry nobody could use a reserved server, so it
 * stays open (the step says to install the plugin first).
 */
export function needsPluginOnly(
  entry: CatalogEntry,
  server: CatalogServer,
): boolean {
  return (
    entry.source === "catalog" &&
    entry.recommendedAccess === "plugin_only" &&
    Boolean(entry.plugin) &&
    server.pluginOnly !== true
  );
}

export type GrantWriteKind = "plugin_only" | "tools" | "setting";

/** One write of the grant step and what came of it. */
export type GrantWrite =
  | { kind: "plugin_only"; ok: true }
  | {
      kind: "tools";
      ok: true;
      tools: string[];
      after: PluginAfterWrite;
      activationError: string | null;
    }
  | { kind: "setting"; ok: true; keys: string[]; kept: string[] }
  | { kind: GrantWriteKind; ok: false; error: unknown };

/** Every write went through and the plugin runs with its new grants. */
export function grantSucceeded(writes: readonly GrantWrite[]): boolean {
  return writes.every(
    (write) =>
      write.ok && (write.kind !== "tools" || write.after === "running"),
  );
}

/**
 * Reserves the server for plugins when the catalog recommends it, then grants
 * the plugin exactly the tools it declared, on the revision it was read at.
 * Each write is reported; the first failure stops the rest. `onWritten` runs
 * after every write attempt (the wizard reloads servers and grants there).
 * Refuses before writing anything when there is no tool to grant.
 */
export async function grantPlugin(
  entry: CatalogEntry,
  server: CatalogServer,
  grants: PluginMcpGrants | undefined,
  onWritten: () => Promise<unknown> = async () => undefined,
): Promise<GrantWrite[]> {
  if (!canGrant(entry, grants)) {
    throw new Error(
      "no tool to grant: the plugin's declared tools are not loaded or empty",
    );
  }
  const writes: GrantWrite[] = [];
  // Tools first, then the reservation: a failed tool grant leaves the server
  // as it was, never reserved for a plugin that holds nothing on it.
  if (entry.plugin && !grantComplete(entry, server, grants)) {
    const tools = requestedTools(grants, entry.catalogId);
    const granted = await setPluginMcpTools(
      entry.plugin,
      [{ server_id: server.id, tools }],
      grants?.revision,
    )
      .then((view): GrantWrite => ({
        kind: "tools",
        ok: true,
        tools,
        after: pluginAfterWrite(view),
        activationError: view.last_activation_error ?? null,
      }))
      .catch((error: unknown): GrantWrite => ({
        kind: "tools",
        ok: false,
        error,
      }));
    writes.push(granted);
    await onWritten();
    if (!granted.ok) return writes;
  }
  if (needsPluginOnly(entry, server)) {
    const reserved = await setMcpServerPluginOnly(server.id, true)
      .then((): GrantWrite => ({ kind: "plugin_only", ok: true }))
      .catch((error: unknown): GrantWrite => ({
        kind: "plugin_only",
        ok: false,
        error,
      }));
    writes.push(reserved);
    await onWritten();
  }
  return writes;
}

/** Each tool with its kind; a tool not listed as reading counts as writing. */
export function toolKinds(
  entry: CatalogEntry,
  tools: readonly string[],
): { name: string; writing: boolean }[] {
  const read = new Set(entry.tools.read);
  const writing = new Set(entry.tools.write);
  return tools.map((name) => ({
    name,
    writing: writing.has(name) || !read.has(name),
  }));
}

function ToolList({
  entry,
  tools,
}: {
  entry: CatalogEntry;
  tools: readonly string[];
}) {
  const t = useTranslations("mcp");
  const kinds = toolKinds(entry, tools);
  const writing = kinds.filter((tool) => tool.writing).length;
  return (
    <Stack gap={4}>
      <span>
        {t("catalog.grant_plugin_tools", {
          count: kinds.length,
          read: kinds.length - writing,
          write: writing,
        })}
      </span>
      {kinds.map((tool) => (
        <Row key={tool.name} gap={8}>
          <Code size={12} color="text">
            {tool.name}
          </Code>
          <Hint>
            {t(tool.writing ? "catalog.tool_writing" : "catalog.tool_reading")}
          </Hint>
        </Row>
      ))}
    </Stack>
  );
}

export function GrantStep({
  entry,
  server,
  grants,
  pluginName,
}: {
  entry: CatalogEntry;
  server: CatalogServer;
  grants: Resource<PluginMcpGrants | undefined> | null;
  /** Display name from the store; the id only while it loads or fails. */
  pluginName?: string;
}) {
  const t = useTranslations("mcp");
  // Reserved only with a plugin to hold the tools (see needsPluginOnly).
  const reserved =
    (entry.recommendedAccess === "plugin_only" && Boolean(entry.plugin)) ||
    server.pluginOnly === true;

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
                  {wanted.length > 0 ? (
                    <ToolList entry={entry} tools={wanted} />
                  ) : (
                    t("catalog.grant_plugin_none")
                  )}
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
      {!entry.plugin && (
        <Hint>
          {t(
            entry.recommendedAccess === "plugin_only"
              ? "catalog.no_plugin_stays_open"
              : "catalog.no_plugin",
          )}
        </Hint>
      )}
    </Stack>
  );
}
