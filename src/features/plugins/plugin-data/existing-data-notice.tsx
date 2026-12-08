"use client";

import { useTranslations } from "next-intl";

import { Checkbox, ErrorBlock, InlineNotice, Stack } from "@/components/ui";
import { ApiError } from "@/lib/core/api";

import { DataSummaryList } from "./data-summary";
import {
  EXISTING_DATA_UNREADABLE_CODE,
  type ExistingDataSummary,
  summarizeExistingData,
} from "./existing-data";

/**
 * #2574 (ADR 0425, D4/D6) — the kernel refused a first SQL grant because an
 * earlier installation left data. Shows what is there and asks, unticked by
 * default, whether the plugin adopts it.
 */
export function ExistingDataNotice({
  summary,
  adopt,
  disabled,
  onAdopt,
}: {
  summary: ExistingDataSummary;
  adopt: boolean;
  disabled: boolean;
  onAdopt: (adopt: boolean) => void;
}) {
  const t = useTranslations("plugins");
  return (
    <InlineNotice tone="warn" title={t("grant.existing_title")}>
      <Stack gap={8}>
        <span>{t("grant.existing_body")}</span>
        <DataSummaryList summary={summarizeExistingData(summary)} />
        <Checkbox
          checked={adopt}
          disabled={disabled}
          label={t("grant.adopt")}
          description={t("grant.adopt_hint")}
          onChange={(event) => onAdopt(event.target.checked)}
        />
      </Stack>
    </InlineNotice>
  );
}

/** A failed grant; the unreadable leftover check gets its own words. */
export function GrantSaveError({ error }: { error: unknown }) {
  const t = useTranslations("plugins");
  const unreadable =
    error instanceof ApiError && error.code === EXISTING_DATA_UNREADABLE_CODE;
  return unreadable ? (
    <ErrorBlock
      error={error}
      what={t("grant.existing_unreadable")}
      todo={t("grant.existing_unreadable_todo")}
    />
  ) : (
    <ErrorBlock error={error} what={t("grant.save_failed")} />
  );
}
