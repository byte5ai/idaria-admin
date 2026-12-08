"use client";

import { useFormatter, useNow, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import {
  Button,
  Code,
  ErrorBlock,
  Skeleton,
  Status,
  TextLink,
} from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  type FieldClassificationAction,
  type FieldClassificationItem,
  type FieldClassificationPreview,
  previewFieldClassification,
} from "@/lib/core/api";

import { FIELDS_LEGACY_PATH } from "../paths";
import { declaredByOf, type FieldItem } from "./api";
import {
  actionLabelKey,
  canOverride,
  DATASET_TOOL,
  decisionText,
  formatDay,
  isCovered,
  modelList,
  reasonText,
  rowActions,
} from "./field-text";
import { OverrideAction } from "./override-action";

type SampleState =
  | { kind: "hidden" }
  | { kind: "loading" }
  | { kind: "error"; error: unknown }
  | { kind: "shown"; preview: FieldClassificationPreview };

export type FieldRowProps = {
  item: FieldItem;
  busyAction: FieldClassificationAction | null;
  notice?: React.ReactNode;
  /** Target of a deep link, for example from a report. */
  highlighted?: boolean;
  onDecide: (
    item: FieldClassificationItem,
    action: FieldClassificationAction,
  ) => void;
  /** "Release anyway" on a field rated personal (ADR 0430). */
  onOverride?: (item: FieldClassificationItem) => Promise<unknown>;
  /** A confirm on this row was answered 409 `overridable: true`. */
  overrideOffered?: boolean;
};

function SampleBox({ preview }: { preview: FieldClassificationPreview }) {
  const t = useTranslations("privacy_fields");
  const real = preview.samples;
  const shown = real.length > 0 ? real : preview.maskedSamples;
  const note =
    preview.samplesWithheld === "owner_scoped_dataset"
      ? t("sample.dataset")
      : real.length > 0
        ? t("sample.real")
        : t("sample.masked");
  return (
    <div className="flex flex-col gap-6 rounded-control border border-line bg-surface px-12 py-10">
      <span className="text-12 text-meta">
        {shown.length > 0 ? note : t("sample.empty")}
      </span>
      {shown.length > 0 && (
        <div className="flex flex-wrap gap-6">
          {shown.map((value, index) => (
            <span
              key={`${index}-${value}`}
              className="rounded-small border border-line px-6 py-2 font-mono text-12 text-ink"
            >
              {value}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function FieldFacts({ item }: { item: FieldClassificationItem }) {
  const t = useTranslations("privacy_fields");
  const format = useFormatter();
  const now = useNow();
  const day = formatDay(item.lastSeenAt, format) ?? "";
  const today = formatDay(now.toISOString(), format);
  const when = day === today ? t("field.today") : day;
  const relation =
    item.relationModels.length > 0
      ? `${t(`shape.${item.valueShape}`)} · ${modelList(item.relationModels, t, format)}`
      : t(`shape.${item.valueShape}`);
  return (
    <span className="flex flex-wrap items-baseline gap-12">
      <code className="bg-transparent font-mono text-14 text-ink">
        {item.fieldPath}
      </code>
      <span className="text-12 text-meta">{relation}</span>
      {item.label !== null && item.label !== item.fieldPath && (
        <span className="text-12 text-meta">
          {t("field.label", { label: item.label })}
        </span>
      )}
      <span className="text-12 text-meta">
        {item.seenCount > 0
          ? t("field.seen", { count: item.seenCount, when })
          : t("field.schema_only", { when })}
      </span>
    </span>
  );
}

export function FieldRow({
  item,
  busyAction,
  notice,
  highlighted = false,
  onDecide,
  onOverride,
  overrideOffered = false,
}: FieldRowProps) {
  const t = useTranslations("privacy_fields");
  const format = useFormatter();
  const [sample, setSample] = useState<SampleState>({ kind: "hidden" });
  const rowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (highlighted) rowRef.current?.scrollIntoView({ block: "center" });
  }, [highlighted]);

  const toggleSample = async () => {
    if (sample.kind === "shown" || sample.kind === "error") {
      setSample({ kind: "hidden" });
      return;
    }
    setSample({ kind: "loading" });
    await previewFieldClassification(item.id)
      .then((preview) => {
        setSample({ kind: "shown", preview });
        return preview;
      })
      .catch((error: unknown) => setSample({ kind: "error", error }));
  };

  const decision = decisionText(item, t, format);
  const legacyCover = item.reasons.some((r) => r.code === "legacy_entry");
  const open = sample.kind === "shown";
  const isDataset = item.toolName === DATASET_TOOL;
  const declaredBy = declaredByOf(item);
  // The declared-by line says it; the reason would repeat it.
  const reasons = declaredBy
    ? item.reasons.filter((r) => r.code !== "plugin_declared")
    : item.reasons;
  const overridable =
    onOverride !== undefined && canOverride(item, overrideOffered);

  return (
    <div
      ref={rowRef}
      className={cn(
        "grid grid-cols-[minmax(0,1fr)_auto] gap-16 border-b border-b-line px-16 py-14",
        open || highlighted ? "bg-lit" : "bg-transparent",
      )}
    >
      <div className="flex min-w-0 flex-col gap-6">
        <FieldFacts item={item} />
        {declaredBy && (
          <span className="text-12 text-meta">
            {t("field.declared_by")}{" "}
            <Code size={12} color="text">
              {declaredBy}
            </Code>
            {/* A released field is past the proposal. */}
            {!isCovered(item.status) && <> · {t("field.declared_note")}</>}
          </span>
        )}
        {(reasons.length > 0 || isDataset) && (
          <ul className="m-0 flex list-disc flex-col gap-2 pl-18">
            {reasons.map((reason, index) => (
              <li
                key={`${reason.code}-${index}`}
                className="text-13 leading-[1.45] text-text"
              >
                {reasonText(reason, t, format)}
              </li>
            ))}
            {isDataset && (
              <li className="text-13 leading-[1.45] text-text">
                {t("field.dataset_note")}
              </li>
            )}
          </ul>
        )}
        <span className="text-12 text-meta">
          {t("field.writes")}{" "}
          <Code size={12} color="text">
            {item.configEntry}
          </Code>
        </span>
        {decision && <span className="text-12 text-meta">{decision}</span>}
        {legacyCover && (
          <div>
            <Status tone="warn">{t("legacy_cover.status")}</Status>{" "}
            <TextLink href={FIELDS_LEGACY_PATH}>
              {t("legacy_cover.convert")}
            </TextLink>
          </div>
        )}
        {sample.kind === "loading" && <Skeleton height={56} />}
        {open && <SampleBox preview={sample.preview} />}
        {sample.kind === "error" && (
          <ErrorBlock what={t("sample.error")} error={sample.error} />
        )}
        {notice}
      </div>
      <div className="flex flex-col items-stretch gap-6">
        {rowActions(item, overrideOffered).map((action, index) => (
          <Button
            key={action}
            size={32}
            variant={index === 0 ? "secondary" : "ghost"}
            loading={busyAction === action}
            disabled={busyAction !== null}
            onClick={() => onDecide(item, action)}
          >
            {t(actionLabelKey(item.status, action))}
          </Button>
        ))}
        {overridable && (
          <OverrideAction
            item={item}
            disabled={busyAction !== null}
            onOverride={onOverride}
          />
        )}
        <TextLink
          icon="eye"
          disabled={sample.kind === "loading"}
          onClick={() => void toggleSample()}
        >
          {open ? t("button.sample_hide") : t("button.sample_show")}
        </TextLink>
      </div>
    </div>
  );
}
