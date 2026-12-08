"use client";

import { useTranslations } from "next-intl";

import { Hint, Skeleton, Stack } from "@/components/ui";
import { useResource } from "@/lib/use-resource";

import { DataSummaryList } from "./data-summary";
import { getPluginData } from "./plugin-data-api";
import { isEmptySummary, summarizeInventory } from "./plugin-data-model";

/**
 * #2574 (ADR 0425, D6) — the uninstall dialog says what stays. Reads the
 * inventory of the installed plugin when the dialog opens; any failure gives
 * one neutral line and nothing else.
 */
export function UninstallDataSummary({ pluginId }: { pluginId: string }) {
  const t = useTranslations("plugin_data");
  const preview = useResource(() => getPluginData(pluginId), [pluginId]);

  if (preview.error !== undefined) return <span>{t("summary.neutral")}</span>;
  if (!preview.data) {
    return (
      <Stack gap={6}>
        <Skeleton width="60%" />
        <Skeleton width="40%" />
      </Stack>
    );
  }
  const summary = summarizeInventory(preview.data.inventory);
  if (isEmptySummary(summary)) return <span>{t("summary.nothing")}</span>;
  return (
    <Stack gap={6}>
      <span>{t("summary.lead")}</span>
      <DataSummaryList summary={summary} />
      <Hint>{t("summary.pointer")}</Hint>
    </Stack>
  );
}
