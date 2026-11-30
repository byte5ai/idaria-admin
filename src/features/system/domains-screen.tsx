"use client";

import { useTranslations } from "next-intl";

import {
  Code,
  EmptyState,
  ErrorBlock,
  Hint,
  InlineNotice,
  Metric,
  Page,
  PageHeader,
  Pane,
  Skeleton,
  StatusSign,
  Table,
  TableScroll,
  Td,
  Th,
} from "@/components/ui";
import { useResource } from "@/lib/use-resource";

import { usePluginKindLabel } from "../plugins/kind-label";
import { type DomainBucket, getDomains } from "./api";

function Stat({
  label,
  value,
  warn,
}: {
  label: string;
  value: number;
  warn?: boolean;
}) {
  return (
    <div className="glass-lit flex flex-col gap-6 rounded-panel border border-line px-18 py-16 shadow-lit">
      <span className="text-13 text-meta">{label}</span>
      <span className="flex items-center gap-8">
        {warn && <StatusSign tone="warn" />}
        <Metric size={32}>{value}</Metric>
      </span>
    </div>
  );
}

function Domain({ bucket }: { bucket: DomainBucket }) {
  const t = useTranslations("system_domains");
  const kindLabel = usePluginKindLabel();
  return (
    <Pane
      flush
      tone={bucket.isFallback ? "warn" : undefined}
      title={<Code size={13}>{bucket.domain}</Code>}
      description={t("plugin_count", { count: bucket.plugins.length })}
    >
      <TableScroll>
        <Table>
          <thead>
            <tr>
              <Th className="w-[40%]">{t("column.id")}</Th>
              <Th className="w-[30%]">{t("column.name")}</Th>
              <Th className="w-[15%]">{t("column.kind")}</Th>
              <Th className="w-[15%]">{t("column.version")}</Th>
            </tr>
          </thead>
          <tbody>
            {bucket.plugins.map((plugin) => (
              <tr key={plugin.id}>
                <Td strong>
                  <Code>{plugin.id}</Code>
                </Td>
                <Td>{plugin.name}</Td>
                <Td>{kindLabel(plugin.kind)}</Td>
                <Td>
                  <Code color="text">{plugin.version}</Code>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </TableScroll>
    </Pane>
  );
}

export function DomainsScreen() {
  const t = useTranslations("system_domains");
  const tSystem = useTranslations("system");
  const resource = useResource(() => getDomains());
  const data = resource.data;

  return (
    <Page>
      <PageHeader
        title={t("page.title")}
        description={t("page.description")}
        breadcrumbs={[
          { label: tSystem("crumb.system"), href: "/system/platform" },
          { label: tSystem("crumb.domains"), href: "/system/domains" },
        ]}
      />
      {data === undefined && resource.loading && (
        <div className="grid grid-cols-[repeat(3,minmax(0,1fr))] gap-14">
          <Skeleton height={92} />
          <Skeleton height={92} />
          <Skeleton height={92} />
        </div>
      )}
      {data === undefined && !resource.loading && (
        <ErrorBlock
          title={t("page.title")}
          error={resource.error}
          onRetry={() => void resource.reload()}
        />
      )}
      {data && (
        <>
          <div className="grid grid-cols-[repeat(3,minmax(0,1fr))] gap-14">
            <Stat label={t("stat.plugins")} value={data.totals.plugins} />
            <Stat label={t("stat.domains")} value={data.totals.domains} />
            <Stat
              label={t("stat.fallbacks")}
              value={data.totals.fallbackDomains}
              warn={data.totals.fallbackDomains > 0}
            />
          </div>
          {data.totals.fallbackDomains > 0 && (
            <InlineNotice
              tone="warn"
              title={t("fallback.title", {
                count: data.totals.fallbackDomains,
              })}
            >
              {t.rich("fallback.body", {
                name: "unknown.<id>",
                code: (chunks) => <Code color="text">{chunks}</Code>,
              })}
            </InlineNotice>
          )}
          {data.buckets.length === 0 ? (
            <EmptyState message={t("empty.message")} hint={t("empty.hint")} />
          ) : (
            data.buckets.map((bucket) => (
              <Domain key={bucket.domain} bucket={bucket} />
            ))
          )}
          <Hint>{t("page.read_only")}</Hint>
        </>
      )}
    </Page>
  );
}
