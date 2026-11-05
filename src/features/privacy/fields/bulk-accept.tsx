"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  ConfirmAction,
  ErrorBlock,
  Fact,
  FactGrid,
  Hint,
  Modal,
  Pane,
  ResultReceipt,
  Skeleton,
  Stack,
  TextLink,
} from "@/components/ui";
import {
  ApiError,
  confirmFieldBulk,
  type FieldBulkBatch,
  type FieldBulkFilter,
  type FieldBulkPreview,
  type FieldBulkResult,
  type FieldBulkUndoResult,
  previewFieldBulkConfirm,
  undoFieldBulk,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { formatDay, type Translate } from "./field-text";

function basisText(code: string, t: Translate): string {
  if (code === "known_non_personal") return t("bulk.basis_known");
  if (code === "haiku") return t("bulk.basis_haiku");
  return t("bulk.basis_unknown", { code });
}

function sorted(record: Record<string, number>): [string, number][] {
  return Object.entries(record)
    .filter(([, count]) => count > 0)
    .sort(([a], [b]) => (a < b ? -1 : 1));
}

/** Exact ids when the preview listed them all, the filter otherwise. */
function bulkTarget(filter: FieldBulkFilter, preview: FieldBulkPreview) {
  return preview.items.length === preview.count && preview.count > 0
    ? { ids: preview.items.map((item) => item.id) }
    : { filter };
}

function PreviewBody({ preview }: { preview: FieldBulkPreview }) {
  const t = useTranslations("privacy_fields");
  const hidden = preview.count - preview.items.length;
  return (
    <Stack>
      <FactGrid columns={2}>
        <Fact label={t("bulk.by_reason")}>
          <Stack gap={2}>
            {sorted(preview.byReason).map(([code, count]) => (
              <span key={code}>
                {count} · {basisText(code, t)}
              </span>
            ))}
          </Stack>
        </Fact>
        <Fact label={t("bulk.by_tool")}>
          <Stack gap={2}>
            {sorted(preview.byTool).map(([tool, count]) => (
              <span key={tool}>
                {count} · <Code>{tool}</Code>
              </span>
            ))}
          </Stack>
        </Fact>
      </FactGrid>
      <Stack gap={6}>
        <Hint>{t("bulk.fields")}</Hint>
        <ul
          tabIndex={0}
          aria-label={t("bulk.fields")}
          className="m-0 flex max-h-200 list-none flex-col gap-2 overflow-y-auto rounded-control border border-line bg-surface px-12 py-10"
        >
          {preview.items.map((item) => (
            <li key={item.id}>
              <Code size={12} color="text">
                {item.entry}
              </Code>
            </li>
          ))}
        </ul>
        {hidden > 0 && <Hint>{t("bulk.more", { count: hidden })}</Hint>}
      </Stack>
    </Stack>
  );
}

export type BulkAcceptModalProps = {
  filter: FieldBulkFilter;
  onCancel: () => void;
  onDone: (result: FieldBulkResult) => void;
};

export function BulkAcceptModal({
  filter,
  onCancel,
  onDone,
}: BulkAcceptModalProps) {
  const t = useTranslations("privacy_fields");
  const tGlobal = useTranslations("global");
  const preview = useResource(() => previewFieldBulkConfirm(filter), [filter]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);
  const count = preview.data?.count ?? 0;

  const confirm = async () => {
    if (!preview.data) return;
    setBusy(true);
    setError(undefined);
    await confirmFieldBulk(bulkTarget(filter, preview.data))
      .then((result) => {
        onDone(result);
        return result;
      })
      .catch((cause: unknown) => {
        setError(cause);
        setBusy(false);
      });
  };

  return (
    <Modal
      open
      width={620}
      onClose={busy ? undefined : onCancel}
      title={
        filter.tool
          ? t("bulk.title_tool", { tool: filter.tool })
          : t("bulk.title")
      }
      description={t("bulk.body")}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onCancel}>
            {tGlobal("button.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={count === 0}
            onClick={() => void confirm()}
          >
            {preview.data
              ? t("bulk.confirm", { count })
              : t("bulk.confirm_pending")}
          </Button>
        </>
      }
    >
      <Stack>
        <span className="text-13 leading-[1.45] text-meta">
          {t("bulk.preview_step")}
        </span>
        {preview.loading && !preview.data && <Skeleton height={120} />}
        {preview.error != null && !preview.data && (
          <ErrorBlock
            what={t("error.preview_load")}
            error={preview.error}
            onRetry={() => void preview.reload()}
          />
        )}
        {preview.data && count === 0 && <Hint>{t("bulk.nothing")}</Hint>}
        {preview.data && count > 0 && <PreviewBody preview={preview.data} />}
        {error != null && <ErrorBlock error={error} />}
      </Stack>
    </Modal>
  );
}

function skipReasons(skipped: readonly { reason: string }[]) {
  const counts = new Map<string, number>();
  for (const skip of skipped) {
    counts.set(skip.reason, (counts.get(skip.reason) ?? 0) + 1);
  }
  return [...counts.entries()].map(([code, count]) => ({ code, count }));
}

export type BulkReceiptProps = {
  result: FieldBulkResult;
  action?: React.ReactNode;
  onRerun: () => void;
};

export function BulkReceipt({ result, action, onRerun }: BulkReceiptProps) {
  const t = useTranslations("privacy_fields");
  return (
    <Pane pad={16}>
      <ResultReceipt
        label={t("receipt.label")}
        applied={t("receipt.applied", { count: result.applied.length })}
        skipped={
          result.skipped.length > 0
            ? t("receipt.skipped", { count: result.skipped.length })
            : undefined
        }
        reasons={skipReasons(result.skipped)}
        note={
          result.remaining > 0 ? (
            <TextLink icon="refresh" onClick={onRerun}>
              {t("receipt.remaining", { count: result.remaining })}
            </TextLink>
          ) : undefined
        }
        action={action}
      />
    </Pane>
  );
}

export function UndoReceipt({ result }: { result: FieldBulkUndoResult }) {
  const t = useTranslations("privacy_fields");
  return (
    <Pane pad={16}>
      <ResultReceipt
        label={t("receipt.undone_label")}
        applied={t("notice.undone", { count: result.reverted.length })}
        skipped={
          result.skipped.length > 0
            ? t("receipt.skipped", { count: result.skipped.length })
            : undefined
        }
        reasons={skipReasons(result.skipped)}
      />
    </Pane>
  );
}

export type UndoBulkProps = {
  batch: FieldBulkBatch;
  onUndone: (result: FieldBulkUndoResult) => void;
  onRejected: (key: "undo_not_latest" | "undo_already") => void;
  label?: React.ReactNode;
};

/** Only the latest bulk action that was not undone can be taken back. */
export function UndoBulk({
  batch,
  onUndone,
  onRejected,
  label,
}: UndoBulkProps) {
  const t = useTranslations("privacy_fields");
  const format = useFormatter();
  const date = formatDay(batch.createdAt, format);

  const undo = () =>
    undoFieldBulk(batch.id)
      .then((result) => {
        onUndone(result);
        return result;
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.code === "not_latest_batch") {
          onRejected("undo_not_latest");
          return null;
        }
        if (error instanceof ApiError && error.code === "already_undone") {
          onRejected("undo_already");
          return null;
        }
        throw error;
      });

  return (
    <ConfirmAction
      level={1}
      tone="warn"
      title={t("undo.title")}
      confirmLabel={t("button.undo_confirm")}
      onConfirm={undo}
      trigger={({ start, busy }) => (
        <TextLink icon="undo" disabled={busy} onClick={start}>
          {label ??
            (date
              ? t("summary.undo_link", { count: batch.count, date })
              : t("summary.undo_link_no_date", { count: batch.count }))}
        </TextLink>
      )}
    >
      <Stack gap={8}>
        <span className="text-14 leading-[1.5] text-text">
          {date
            ? t("undo.body", { count: batch.count, date })
            : t("undo.body_no_date", { count: batch.count })}
        </span>
        {batch.actorEmail && (
          <Hint>{t("undo.by", { actor: batch.actorEmail })}</Hint>
        )}
      </Stack>
    </ConfirmAction>
  );
}
