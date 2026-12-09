"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Code, Hint, Prose, Stack } from "@/components/ui";

import {
  isBlankKeptData,
  type KeptDataSummary,
  type KeptKernelTable,
} from "./install-kept-data";

function Section({
  heading,
  children,
}: {
  heading: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <h3 className="m-0 text-13 font-medium text-ink">{heading}</h3>
      {children}
    </section>
  );
}

function useRowsText(): (table: KeptKernelTable) => string {
  const t = useTranslations("plugins");
  return (table) =>
    table.rows === null
      ? t("kept_data_confirm.rows_unknown")
      : t(
          table.estimated
            ? "kept_data_confirm.rows_estimated"
            : "kept_data_confirm.rows",
          { count: table.rows },
        );
}

/**
 * #2650 (ADR 0441) — what an earlier installation of this plugin id left
 * behind: memory trees by path, kernel tables by name with their rows, and
 * the number of object-store files. Nothing beyond the kernel's summary.
 */
export function KeptDataConfirmBody({
  pluginName,
  summary,
}: {
  pluginName: string;
  summary: KeptDataSummary | null;
}) {
  const t = useTranslations("plugins");
  const rowsText = useRowsText();
  const list =
    "m-0 flex list-disc flex-col gap-4 pl-20 text-14 leading-[1.5] text-text tabular-nums";

  return (
    <Stack gap={16}>
      <Prose>{t("kept_data_confirm.lead", { plugin: pluginName })}</Prose>
      {isBlankKeptData(summary) || summary === null ? (
        <Hint>{t("kept_data_confirm.summary_unreadable")}</Hint>
      ) : (
        <>
          {summary.memoryTrees.length > 0 && (
            <Section
              heading={t("kept_data_confirm.memory_heading", {
                count: summary.memoryTrees.length,
              })}
            >
              <ul className={list}>
                {summary.memoryTrees.map((tree) => (
                  <li key={tree.path}>
                    <Code color="text">{tree.path}</Code>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {summary.kernelTables.length > 0 && (
            <Section
              heading={t("kept_data_confirm.tables_heading", {
                count: summary.kernelTables.length,
              })}
            >
              <ul className={list}>
                {summary.kernelTables.map((table) => (
                  <li key={table.name}>
                    <Code color="text">{table.name}</Code> · {rowsText(table)}
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {summary.objectFiles !== 0 && (
            <Section heading={t("kept_data_confirm.files_heading")}>
              <span className="text-14 leading-[1.5] text-text tabular-nums">
                {summary.objectFiles === null
                  ? t("kept_data_confirm.files_unknown")
                  : t("kept_data_confirm.files", {
                      count: summary.objectFiles,
                    })}
              </span>
            </Section>
          )}
        </>
      )}
      <Hint>{t("kept_data_confirm.choice")}</Hint>
    </Stack>
  );
}
