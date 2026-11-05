"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import {
  Code,
  DegradedSection,
  EmptyState,
  ErrorBlock,
  Hint,
  LoadMore,
  Pane,
  Select,
  Stack,
  Status,
  Table,
  TableScroll,
  TableSkeletonRows,
  Td,
  Th,
} from "@/components/ui";
import {
  listMcpCallLog,
  type McpCallLogEntry,
  type McpServerNode,
} from "@/lib/core/agent-builder";
import { supportDetail } from "@/lib/core/scan-failure";
import { useResource } from "@/lib/use-resource";

const PAGE_SIZE = 100;
const ALL_SERVERS = "all";

function AuditRow({ entry }: { entry: McpCallLogEntry }) {
  const t = useTranslations("mcp");
  const format = useFormatter();
  // The backend writes `unresolved` for calls that had no identity to act as.
  const identity =
    entry.actingIdentity && entry.actingIdentity !== "unresolved"
      ? entry.actingIdentity
      : null;
  return (
    <tr>
      <Td>
        <Hint className="whitespace-nowrap">
          {format.dateTime(new Date(entry.calledAt), {
            dateStyle: "short",
            timeStyle: "medium",
          })}
        </Hint>
      </Td>
      <Td strong>{entry.serverName}</Td>
      <Td>
        <Code color="text">{entry.toolName}</Code>
      </Td>
      <Td>
        {t(`audit.kind_${entry.callerKind}`)}
        {entry.callerAgent && <Hint className="ml-8">{entry.callerAgent}</Hint>}
      </Td>
      <Td>
        {identity ? (
          <Code size={12} color="text">
            {identity}
          </Code>
        ) : (
          <Hint>{t("audit.unresolved")}</Hint>
        )}
      </Td>
      <Td>
        <Status tone={entry.ok ? "ok" : "down"}>
          {entry.ok ? t("audit.ok") : t("audit.failed")}
        </Status>
        {!entry.ok && entry.error && (
          <Hint className="mt-2 block max-w-300 wrap-anywhere">
            {supportDetail(entry.error)}
          </Hint>
        )}
      </Td>
      <Td align="right">
        {t("audit.duration_value", { ms: entry.durationMs })}
      </Td>
    </tr>
  );
}

function AuditTable({ serverId }: { serverId: string | undefined }) {
  const t = useTranslations("mcp");
  const log = useResource(
    () => listMcpCallLog({ limit: PAGE_SIZE, serverId }).then((r) => r.entries),
    [serverId],
  );
  const [more, setMore] = useState<McpCallLogEntry[]>([]);
  const [exhausted, setExhausted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>();

  if (log.error && !log.data) {
    return (
      <DegradedSection
        title={t("tab.audit")}
        reason={t("error.audit_failed")}
        onRetry={() => void log.reload()}
      />
    );
  }
  if (log.data?.length === 0)
    return <EmptyState message={t("empty.no_calls")} />;

  const entries = [...(log.data ?? []), ...more];
  const pageFull = (log.data?.length ?? 0) === PAGE_SIZE;

  const loadMore = async () => {
    setLoading(true);
    setError(undefined);
    await listMcpCallLog({
      limit: PAGE_SIZE,
      serverId,
      beforeId: entries[entries.length - 1]?.id,
    })
      .then((page) => {
        setMore([...more, ...page.entries]);
        setExhausted(page.entries.length < PAGE_SIZE);
        return page;
      })
      .catch((cause: unknown) => setError(cause));
    setLoading(false);
  };

  return (
    <Stack>
      <Pane flush>
        <TableScroll>
          <Table className="min-w-860">
            <thead>
              <tr>
                <Th>{t("column.time")}</Th>
                <Th>{t("column.server")}</Th>
                <Th>{t("column.tool")}</Th>
                <Th>{t("column.caller")}</Th>
                <Th>{t("column.identity")}</Th>
                <Th>{t("column.result")}</Th>
                <Th align="right">{t("column.duration")}</Th>
              </tr>
            </thead>
            <tbody>
              {!log.data && <TableSkeletonRows rows={5} columns={7} />}
              {entries.map((entry) => (
                <AuditRow key={entry.id} entry={entry} />
              ))}
            </tbody>
          </Table>
        </TableScroll>
      </Pane>
      {pageFull && !exhausted && (
        <LoadMore onClick={() => void loadMore()} loading={loading} />
      )}
      {Boolean(error) && <ErrorBlock error={error} />}
    </Stack>
  );
}

export function AuditPane({
  servers,
}: {
  servers: McpServerNode[] | undefined;
}) {
  const t = useTranslations("mcp");
  const [serverId, setServerId] = useState(ALL_SERVERS);
  return (
    <Stack>
      <Select
        aria-label={t("audit.filter")}
        className="w-280"
        value={serverId}
        onChange={setServerId}
        options={[
          { value: ALL_SERVERS, label: t("audit.all_servers") },
          ...(servers ?? []).map((server) => ({
            value: server.id,
            label: server.name,
          })),
        ]}
      />
      <AuditTable
        key={serverId}
        serverId={serverId === ALL_SERVERS ? undefined : serverId}
      />
    </Stack>
  );
}
