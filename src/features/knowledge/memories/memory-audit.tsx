"use client";

import { useTranslations } from "next-intl";

import {
  Button,
  Code,
  EmptyState,
  Pane,
  Table,
  TableScroll,
  TableSkeletonRows,
  Td,
  Th,
} from "@/components/ui";
import type { MemorableAclAuditEntry } from "@/lib/core/api";
import type { Resource } from "@/lib/use-resource";

import { SourceFailure } from "../shared/source-failure";
import { useKnowledgeFormat } from "../shared/use-knowledge-format";

function owners(list: readonly string[] | null): string {
  return list === null ? "–" : String(list.length);
}

/** Who did what to a memory. Stays after the memory is gone. */
export function MemoryAudit({
  audit,
}: {
  audit: Resource<{ items: MemorableAclAuditEntry[] }>;
}) {
  const t = useTranslations("memories");
  const format = useKnowledgeFormat();
  const items = audit.data?.items ?? [];
  const reload = () => void audit.reload();

  if (audit.error !== undefined) {
    return (
      <SourceFailure
        error={audit.error}
        title={t("title.audit")}
        onRetry={reload}
      />
    );
  }
  if (!audit.loading && items.length === 0) {
    return <EmptyState title={t("title.audit")} message={t("audit.empty")} />;
  }

  return (
    <Pane
      flush
      title={t("title.audit")}
      actions={
        <Button
          size={32}
          icon="refresh"
          loading={audit.loading}
          onClick={reload}
        >
          {t("button.reload")}
        </Button>
      }
    >
      <TableScroll>
        <Table className="min-w-860">
          <thead>
            <tr>
              <Th className="w-200">{t("audit.action")}</Th>
              <Th className="w-160">{t("audit.at")}</Th>
              <Th>{t("audit.actor")}</Th>
              <Th className="w-120" align="right">
                {t("audit.owners")}
              </Th>
              <Th>{t("audit.reason")}</Th>
            </tr>
          </thead>
          <tbody>
            {audit.loading && items.length === 0 ? (
              <TableSkeletonRows columns={5} rows={3} />
            ) : (
              items.map((entry) => (
                <tr key={entry.id}>
                  <Td strong>{t(`audit_action.${entry.action}`)}</Td>
                  <Td>{format.dateTime(entry.createdAt)}</Td>
                  <Td>
                    <Code size={12} color="text">
                      {entry.actorOmadiaUserId}
                    </Code>
                    {entry.actorChannelIdentityId && (
                      <>
                        {" · "}
                        <Code size={12} color="meta">
                          {entry.actorChannelIdentityId}
                        </Code>
                      </>
                    )}
                  </Td>
                  <Td align="right">
                    {owners(entry.beforeOwners)} → {owners(entry.afterOwners)}
                  </Td>
                  <Td>{entry.reason ?? "–"}</Td>
                </tr>
              ))
            )}
          </tbody>
        </Table>
      </TableScroll>
    </Pane>
  );
}
