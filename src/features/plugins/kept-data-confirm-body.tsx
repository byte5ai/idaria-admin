"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Code, Hint, Prose, Stack } from "@/components/ui";
import { ApiError } from "@/lib/core/api";
import { errorHelpLine } from "@/lib/core/error-help";

import { BulletList, DescriptorSection } from "./descriptor-list";
import {
  boundList,
  KEPT_DATA_CODE,
  KEPT_DATA_UNREADABLE_CODE,
  type KeptDataSummary,
  keptDataView,
  type KeptKernelTable,
  type KeptMemoryTree,
} from "./install-kept-data";

/** At most the list limit of entries, then "+N more". */
function BoundedList<T>({
  items,
  render,
}: {
  items: readonly T[];
  render: (item: T) => ReactNode;
}) {
  const t = useTranslations("plugins");
  const { shown, more } = boundList(items);
  const lines = shown.map(render);
  return (
    <BulletList
      items={
        more > 0
          ? [...lines, t("kept_data_confirm.more", { count: more })]
          : lines
      }
    />
  );
}

function MemoryTrees({ trees }: { trees: readonly KeptMemoryTree[] }) {
  const t = useTranslations("plugins");
  if (trees.length === 0) return null;
  return (
    <DescriptorSection
      heading={t("kept_data_confirm.memory_heading", { count: trees.length })}
    >
      <BoundedList
        items={trees}
        render={(tree) => (
          <>
            <Code color="text">{tree.path}</Code>
            {tree.kind && ` · ${t(`kept_data_confirm.kind.${tree.kind}`)}`}
          </>
        )}
      />
    </DescriptorSection>
  );
}

function KernelTables({ tables }: { tables: readonly KeptKernelTable[] }) {
  const t = useTranslations("plugins");
  if (tables.length === 0) return null;
  const rows = (table: KeptKernelTable) =>
    table.rows === null
      ? t("kept_data_confirm.rows_unknown")
      : t(
          table.estimated
            ? "kept_data_confirm.rows_estimated"
            : "kept_data_confirm.rows",
          { count: table.rows },
        );
  return (
    <DescriptorSection
      heading={t("kept_data_confirm.tables_heading", { count: tables.length })}
    >
      <BoundedList
        items={tables}
        render={(table) => (
          <>
            <Code color="text">{table.name}</Code> · {rows(table)}
          </>
        )}
      />
    </DescriptorSection>
  );
}

function ObjectFiles({ count }: { count: number | null }) {
  const t = useTranslations("plugins");
  if (count === 0) return null;
  return (
    <DescriptorSection heading={t("kept_data_confirm.files_heading")}>
      <span className="text-14 leading-[1.5] text-text tabular-nums">
        {count === null
          ? t("kept_data_confirm.files_unknown")
          : t("kept_data_confirm.files", { count })}
      </span>
    </DescriptorSection>
  );
}

function KeptDataLists({ summary }: { summary: KeptDataSummary }) {
  return (
    <>
      <MemoryTrees trees={summary.memoryTrees} />
      <KernelTables tables={summary.kernelTables} />
      <ObjectFiles count={summary.objectFiles} />
    </>
  );
}

/**
 * #2650 (ADR 0441) — what an earlier installation of this plugin id left
 * behind, as the kernel summarised it, and nothing beyond that.
 */
export function KeptDataConfirmBody({
  pluginName,
  summary,
}: {
  pluginName: string;
  summary: KeptDataSummary | null;
}) {
  const t = useTranslations("plugins");
  const view = keptDataView(summary);
  return (
    <Stack gap={16}>
      <Prose>{t("kept_data_confirm.lead", { plugin: pluginName })}</Prose>
      {view.state === "listed" ? (
        <KeptDataLists summary={view.summary} />
      ) : (
        <Hint>
          {t(
            view.state === "empty"
              ? "kept_data_confirm.summary_empty"
              : "kept_data_confirm.summary_unreadable",
          )}
        </Hint>
      )}
      <Hint>{t("kept_data_confirm.choice")}</Hint>
    </Stack>
  );
}

const KEPT_DATA_CODES: readonly string[] = [
  KEPT_DATA_CODE,
  KEPT_DATA_UNREADABLE_CODE,
];

/**
 * The localized sentence pair for the two kept-data codes, `null` for any
 * other error: the kernel's own message is English.
 */
export function useKeptDataErrorText(): (error: unknown) => string | null {
  const t = useTranslations("global");
  return (error) => {
    if (!(error instanceof ApiError) || !error.code) return null;
    if (!KEPT_DATA_CODES.includes(error.code)) return null;
    return errorHelpLine(error.code, (key) =>
      t(key.replace(/^errorHelp\./, "error_help.")),
    );
  };
}
