"use client";

import { useFormatter, useTranslations } from "next-intl";

import {
  Code,
  Hint,
  Stack,
  Status,
  Table,
  TableScroll,
  Td,
  Th,
} from "@/components/ui";

import {
  type PluginTableState,
  pluginTableStates,
  type PurgePluginData,
  unreachableReasonKey,
} from "./purge-plugin-data";

const TONE = {
  reached: "ok",
  unreachable: "warn",
  undeclared: "warn",
  pending: "warn",
} as const;

function key(entry: PluginTableState, index: number): string {
  const table = "table" in entry ? entry.table : "";
  return `${index}\u0000${entry.state}\u0000${entry.pluginId}\u0000${table}`;
}

function TableCell({ entry }: { entry: PluginTableState }) {
  const t = useTranslations("system_purge");
  if (entry.state === "undeclared")
    return <>{t("plugin_tables.undeclared_tables", { count: entry.tables })}</>;
  if (entry.state === "pending") return <>{t("plugin_tables.all_tables")}</>;
  return <Code color="ink">{entry.table}</Code>;
}

function DetailCell({ entry }: { entry: PluginTableState }) {
  const t = useTranslations("system_purge");
  switch (entry.state) {
    case "reached":
      return (
        <>
          {t(`plugin_tables.action.${entry.action}`)}
          {entry.withdrawn && ` · ${t("plugin_tables.withdrawn")}`}
          {entry.countFailedClass !== undefined && (
            <>
              {" · "}
              {t.rich("plugin_tables.count_failed", {
                sqlStateClass: entry.countFailedClass,
                code: (chunks) => <Code color="text">{chunks}</Code>,
              })}
            </>
          )}
        </>
      );
    case "unreachable":
      return <>{t(unreachableReasonKey(entry.reason))}</>;
    case "undeclared":
      return <>{t("plugin_tables.undeclared_detail")}</>;
    case "pending":
      return <>{t("plugin_tables.pending_detail")}</>;
  }
}

function RowsCell({ entry }: { entry: PluginTableState }) {
  const t = useTranslations("system_purge");
  const format = useFormatter();
  if (entry.state !== "reached") return null;
  return entry.rows === null ? (
    <>{t("plugin_tables.not_counted")}</>
  ) : (
    <>{format.number(entry.rows)}</>
  );
}

/**
 * ADR 0426 — the plugin layer of a user purge, one line per table: reached,
 * unreachable with the reason, not declared, declaration pending. Nothing on
 * a kernel without the block.
 */
export function PluginTables({ data }: { data: PurgePluginData | undefined }) {
  const t = useTranslations("system_purge");
  if (!data) return null;
  const states = pluginTableStates(data);
  return (
    <Stack gap={8}>
      <Hint>{t("plugin_tables.title")}</Hint>
      {states.length === 0 ? (
        <Hint>{t("plugin_tables.empty")}</Hint>
      ) : (
        <TableScroll>
          <Table>
            <thead>
              <tr>
                <Th className="w-200">{t("plugin_tables.column_plugin")}</Th>
                <Th>{t("plugin_tables.column_table")}</Th>
                <Th className="w-200">{t("plugin_tables.column_state")}</Th>
                <Th>{t("plugin_tables.column_detail")}</Th>
                <Th className="w-120" align="right">
                  {t("plugin_tables.column_rows")}
                </Th>
              </tr>
            </thead>
            <tbody>
              {states.map((entry, index) => (
                <tr key={key(entry, index)}>
                  <Td>
                    <Code color="ink">{entry.pluginId}</Code>
                  </Td>
                  <Td>
                    <TableCell entry={entry} />
                  </Td>
                  <Td>
                    <Status tone={TONE[entry.state]}>
                      {t(`plugin_tables.state.${entry.state}`)}
                    </Status>
                  </Td>
                  <Td className="whitespace-normal">
                    <DetailCell entry={entry} />
                  </Td>
                  <Td align="right">
                    <RowsCell entry={entry} />
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableScroll>
      )}
    </Stack>
  );
}
