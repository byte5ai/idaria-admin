"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  EmptyState,
  ErrorBlock,
  Hint,
  InlineNotice,
  Page,
  PageHeader,
  Pane,
  ResultReceipt,
  Skeleton,
  Stack,
  Status,
} from "@/components/ui";
import {
  ApiError,
  convertLegacyFieldEntry,
  type LegacyConversionResult,
  type LegacyFieldEntry,
  listLegacyFieldEntries,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { FIELDS_PATH } from "../paths";
import { scopeText } from "./field-text";

function ConversionReceipt({ result }: { result: LegacyConversionResult }) {
  const t = useTranslations("privacy_fields");
  return (
    <Pane pad={16}>
      <Stack>
        <ResultReceipt
          label={t("legacy.result_label", { entry: result.entry })}
          applied={t("legacy.added", { count: result.added.length })}
          skipped={
            result.skipped.length > 0
              ? t("legacy.skipped", { count: result.skipped.length })
              : undefined
          }
          failed={
            result.skippedPersonal.length > 0
              ? t("legacy.personal_count", {
                  count: result.skippedPersonal.length,
                })
              : undefined
          }
          note={
            result.conflicts.length > 0
              ? t("legacy.conflicts", { count: result.conflicts.length })
              : undefined
          }
        />
        {result.skippedPersonal.length > 0 && (
          <Stack gap={2}>
            {result.skippedPersonal.map((field) => (
              <Hint key={field.id}>
                <Code size={12} color="text">
                  {field.toolName}
                </Code>{" "}
                · {scopeText(field, t)} ·{" "}
                <Code size={12} color="text">
                  {field.fieldPath}
                </Code>
              </Hint>
            ))}
          </Stack>
        )}
      </Stack>
    </Pane>
  );
}

function LegacyEntry({
  legacy,
  busy,
  disabled,
  onConvert,
}: {
  legacy: LegacyFieldEntry;
  busy: boolean;
  disabled: boolean;
  onConvert: () => void;
}) {
  const t = useTranslations("privacy_fields");
  return (
    <Pane
      pad={16}
      title={<Code>{legacy.entry}</Code>}
      description={
        legacy.covers.length > 0
          ? `${t("legacy.applies_all")} · ${t("legacy.covers", { count: legacy.covers.length })}`
          : t("legacy.applies_all")
      }
      actions={
        <Button
          size={32}
          loading={busy}
          disabled={disabled}
          onClick={onConvert}
        >
          {t("button.convert")}
        </Button>
      }
    >
      {legacy.covers.length === 0 ? (
        <Hint>{t("legacy.covers_none")}</Hint>
      ) : (
        <Stack gap={6}>
          {legacy.covers.map((field) => (
            <div
              key={field.id}
              className="flex flex-wrap items-baseline gap-8 text-13 text-text"
            >
              <Code size={12} color="text">
                {field.toolName}
              </Code>
              <span className="text-meta">{scopeText(field, t)}</span>
              <Code size={12}>{field.fieldPath}</Code>
              {field.personal ? (
                <Status tone="warn">{t("legacy.personal")}</Status>
              ) : (
                <Code size={12} color="meta">
                  → {field.configEntry}
                </Code>
              )}
            </div>
          ))}
        </Stack>
      )}
    </Pane>
  );
}

export function LegacyView() {
  const t = useTranslations("privacy_fields");
  const entries = useResource(listLegacyFieldEntries);
  const [busyEntry, setBusyEntry] = useState<string | null>(null);
  const [result, setResult] = useState<LegacyConversionResult | null>(null);
  const [gone, setGone] = useState<string | null>(null);
  const [failure, setFailure] = useState<{
    entry: string;
    error: unknown;
  } | null>(null);

  const convert = async (entry: string) => {
    setBusyEntry(entry);
    setResult(null);
    setGone(null);
    setFailure(null);
    await convertLegacyFieldEntry(entry)
      .then((converted) => {
        setResult(converted);
        return entries.reload();
      })
      .catch(async (error: unknown) => {
        if (
          error instanceof ApiError &&
          error.code === "legacy_entry_not_found"
        ) {
          setGone(entry);
          await entries.reload();
          return;
        }
        setFailure({ entry, error });
      });
    setBusyEntry(null);
  };

  const list = entries.data?.entries;

  return (
    <Page>
      <PageHeader
        title={t("legacy.title")}
        breadcrumbs={[
          { label: t("page.section") },
          { label: t("page.title"), href: FIELDS_PATH },
          { label: t("legacy.title") },
        ]}
        description={t("legacy.description")}
        actions={
          <Button variant="ghost" href={FIELDS_PATH}>
            {t("button.back_to_fields")}
          </Button>
        }
      />
      {result && <ConversionReceipt result={result} />}
      {gone && (
        <InlineNotice tone="warn" title={t("legacy.gone", { entry: gone })} />
      )}
      {failure && (
        <ErrorBlock
          what={t("legacy.convert_error", { entry: failure.entry })}
          error={failure.error}
        />
      )}
      {entries.loading && !list && <Skeleton height={120} />}
      {entries.error != null && !list && (
        <ErrorBlock
          title={t("legacy.load_error")}
          error={entries.error}
          onRetry={() => void entries.reload()}
        />
      )}
      {list?.length === 0 && <EmptyState message={t("empty.legacy")} />}
      {list?.map((legacy) => (
        <LegacyEntry
          key={legacy.entry}
          legacy={legacy}
          busy={busyEntry === legacy.entry}
          disabled={busyEntry !== null}
          onConvert={() => void convert(legacy.entry)}
        />
      ))}
    </Page>
  );
}
