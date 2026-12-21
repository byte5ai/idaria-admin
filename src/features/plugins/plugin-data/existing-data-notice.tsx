"use client";

import { useTranslations } from "next-intl";

import { Checkbox, ErrorBlock, InlineNotice, Stack } from "@/components/ui";
import { ApiError } from "@/lib/core/api";
import { serverErrorMessage } from "@/lib/core/api-error-message";

import { DataSummaryList } from "./data-summary";
import {
  EXISTING_DATA_UNREADABLE_CODE,
  type ExistingDataSummary,
  summarizeExistingData,
} from "./existing-data";

/**
 * #2574 (ADR 0425, D4/D6) — the kernel found existing SQL data. Shows what is there and asks, unticked by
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

/** Explain grant refusals in both the installer and the grants pane. */
export function GrantSaveError({ error }: { error: unknown }) {
  const t = useTranslations("plugins");
  if (
    error instanceof ApiError &&
    error.code === "runtime.invalid_public_path"
  ) {
    const reason = serverErrorMessage(error);
    // The kernel uses one code for several reasons and only names the root in the message.
    const root = reason?.match(
      /overlaps the core-reserved root '([^']+)'/,
    )?.[1];
    return (
      <ErrorBlock
        error={error}
        what={
          root
            ? t("grant.reserved_path", { root })
            : (reason ?? t("grant.invalid_path"))
        }
        todo={t("grant.change_path")}
      />
    );
  }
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
