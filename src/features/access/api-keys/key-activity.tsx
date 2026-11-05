"use client";

import { useFormatter, useTranslations } from "next-intl";

import {
  Code,
  ErrorBlock,
  Hint,
  Pane,
  Status,
  Table,
  TableScroll,
  TableSkeletonRows,
  Td,
  Th,
} from "@/components/ui";
import { listApiKeyUsage } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { USAGE_KEY, USAGE_TONE } from "./key-text";

export function KeyActivity({ id, label }: { id: string; label: string }) {
  const t = useTranslations("api_keys");
  const format = useFormatter();
  const usage = useResource(() => listApiKeyUsage(id), [id]);
  const entries = usage.data?.entries;
  const title = t("activity.title", { label });

  if (usage.error != null && !entries) {
    return (
      <ErrorBlock
        title={t("activity.error")}
        error={usage.error}
        onRetry={() => void usage.reload()}
      />
    );
  }
  if (entries?.length === 0) {
    return (
      <Pane pad={16} title={title}>
        <Hint>{t("activity.empty")}</Hint>
      </Pane>
    );
  }
  return (
    <Pane flush title={title}>
      <TableScroll>
        <Table>
          <thead>
            <tr>
              <Th>{t("activity.time")}</Th>
              <Th>{t("activity.request")}</Th>
              <Th>{t("activity.result")}</Th>
            </tr>
          </thead>
          <tbody>
            {!entries && <TableSkeletonRows rows={3} columns={3} />}
            {entries?.map((entry, index) => (
              <tr key={`${entry.at}-${index}`}>
                <Td strong>
                  <Code>
                    {format.dateTime(new Date(entry.at), {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                  </Code>
                </Td>
                <Td>
                  <Code color="text">
                    {entry.method} {entry.route}
                  </Code>
                </Td>
                <Td>
                  <Status tone={USAGE_TONE[entry.status] ?? "down"}>
                    {t(`activity.${USAGE_KEY[entry.status] ?? "failed"}`)}
                  </Status>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </TableScroll>
    </Pane>
  );
}
