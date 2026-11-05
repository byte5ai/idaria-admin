"use client";

import { useTranslations } from "next-intl";

import {
  Button,
  Code,
  EmptyState,
  Hint,
  Row,
  Stack,
  Table,
  TableScroll,
  TableSkeletonRows,
  Td,
  Th,
} from "@/components/ui";
import { listMemoryPromotions } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { SourceFailure } from "../shared/source-failure";
import { useKnowledgeFormat } from "../shared/use-knowledge-format";
import { formatBytes } from "./context-paths";

const LOG_LIMIT = 100;

export function PromotionLog({
  agentSlug,
  token,
}: {
  agentSlug: string | null;
  /** Bumped after a promote so the log rereads. */
  token: number;
}) {
  const t = useTranslations("memory_context");
  const format = useKnowledgeFormat();
  const log = useResource(
    () =>
      agentSlug
        ? listMemoryPromotions(agentSlug, { limit: LOG_LIMIT })
        : Promise.resolve({ entries: [] }),
    [agentSlug, token],
  );

  if (!agentSlug) return <Hint>{t("log.pick_agent")}</Hint>;
  if (log.error !== undefined) {
    return (
      <SourceFailure
        error={log.error}
        title={t("tab.log")}
        unavailable={t("log.unavailable")}
        onRetry={() => void log.reload()}
      />
    );
  }
  const entries = log.data?.entries ?? [];
  if (!log.loading && entries.length === 0) {
    return <EmptyState message={t("log.empty")} />;
  }

  return (
    <Stack>
      <Row justify="between">
        <Hint>{t("log.latest", { count: LOG_LIMIT })}</Hint>
        <Button
          size={32}
          icon="refresh"
          loading={log.loading}
          onClick={() => void log.reload()}
        >
          {t("button.reload")}
        </Button>
      </Row>
      <div className="overflow-hidden rounded-control border border-line">
        <TableScroll>
          <Table className="min-w-860">
            <thead>
              <tr>
                <Th className="w-150">{t("log.at")}</Th>
                <Th>{t("log.actor")}</Th>
                <Th className="w-80">{t("log.mode")}</Th>
                <Th>{t("log.source")}</Th>
                <Th>{t("log.target")}</Th>
                <Th>{t("log.reason")}</Th>
                <Th className="w-80" align="right">
                  {t("log.bytes")}
                </Th>
              </tr>
            </thead>
            <tbody>
              {log.loading && entries.length === 0 ? (
                <TableSkeletonRows columns={7} rows={3} />
              ) : (
                entries.map((entry) => (
                  <tr key={`${entry.ts}-${entry.targetPath}`}>
                    <Td>{format.dateTime(entry.ts)}</Td>
                    <Td>{entry.actor}</Td>
                    <Td>
                      <Code size={12} color="text">
                        {entry.mode}
                      </Code>
                    </Td>
                    <Td>
                      <Code size={12} color="text">
                        {entry.sourcePath}
                      </Code>
                    </Td>
                    <Td>
                      <Code size={12} color="text">
                        {entry.targetPath}
                      </Code>
                    </Td>
                    <Td>{entry.reason ?? t("log.no_reason")}</Td>
                    <Td align="right">{formatBytes(entry.bytes)}</Td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        </TableScroll>
      </div>
    </Stack>
  );
}
