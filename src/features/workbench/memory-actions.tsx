"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  ConfirmAction,
  ErrorBlock,
  Field,
  Hint,
  Icon,
  Modal,
  Row,
  Segmented,
  Stack,
  TextArea,
  TextLink,
} from "@/components/ui";
import {
  createMemory,
  type CreateMemoryResponse,
  deleteMemory,
  type MemorableKind,
} from "@/lib/core/api";
import type { PalaiaExcerpt } from "@/lib/core/chat-sessions";

import { RATIONALE_MAX_LENGTH, SUMMARY_MAX_LENGTH } from "./chat-model";

const KINDS: readonly MemorableKind[] = [
  "decision",
  "insight",
  "preference",
  "reference",
];
const PREFILL = 240;

function memoryHref(id: string) {
  return `/knowledge/memories/${encodeURIComponent(id)}`;
}

function prefill(content: string): string {
  const clean = content.trim().replace(/\s+/g, " ");
  return clean.length > PREFILL
    ? `${clean.slice(0, PREFILL).trimEnd()}…`
    : clean;
}

function Saved({
  saved,
  onClose,
}: {
  saved: CreateMemoryResponse;
  onClose: () => void;
}) {
  const t = useTranslations("workbench");
  return (
    <Modal
      open
      width={520}
      onClose={onClose}
      title={t("memory.saved_title")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("button.close")}
          </Button>
          <Button
            variant="primary"
            href={memoryHref(saved.memorableKnowledgeNodeId)}
          >
            {t("memory.open")}
          </Button>
        </>
      }
    >
      <Code size={12}>{saved.memorableKnowledgeNodeId}</Code>
    </Modal>
  );
}

function SaveDialog({
  turnId,
  content,
  excerpt,
  onClose,
  onSaved,
}: {
  turnId: string;
  content: string;
  excerpt?: PalaiaExcerpt;
  onClose: () => void;
  onSaved: (saved: CreateMemoryResponse) => void;
}) {
  const t = useTranslations("workbench");
  const [kind, setKind] = useState<MemorableKind>(
    excerpt?.suggestedKind ?? "insight",
  );
  const [summary, setSummary] = useState(
    excerpt?.suggestedSummary ?? prefill(content),
  );
  const [rationale, setRationale] = useState(excerpt?.suggestedRationale ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);

  const insert = (text: string) => {
    setSummary((current) => {
      const separator = current && !current.endsWith("\n") ? "\n" : "";
      return `${current}${separator}„${text}“`;
    });
  };

  const submit = async () => {
    setBusy(true);
    setError(undefined);
    const body = rationale.trim();
    await createMemory({
      kind,
      summary: summary.trim(),
      derivedFromTurnIds: [turnId],
      ...(body ? { rationale: body } : {}),
      ...(excerpt?.excerpts.length
        ? {
            palaiaExcerpts: {
              texts: excerpt.excerpts,
              source: excerpt.source,
            },
          }
        : {}),
    })
      .then((saved) => {
        onSaved(saved);
        return saved;
      })
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  };

  return (
    <Modal
      open
      width={620}
      onClose={busy ? undefined : onClose}
      title={t("memory.title")}
      description={excerpt ? t(`memory.source.${excerpt.source}`) : undefined}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {t("button.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={summary.trim().length === 0}
            onClick={() => void submit()}
          >
            {t("button.save")}
          </Button>
        </>
      }
    >
      <Field label={t("memory.kind")}>
        <Segmented
          aria-label={t("memory.kind")}
          value={kind}
          onChange={setKind}
          options={KINDS.map((value) => ({
            value,
            label: t(`memory.kind_value.${value}`),
          }))}
        />
      </Field>
      <Field
        label={t("memory.summary")}
        required
        aside={
          <span className="text-12 text-meta tabular-nums">
            {summary.length} / {SUMMARY_MAX_LENGTH}
          </span>
        }
      >
        <TextArea
          rows={3}
          maxLength={SUMMARY_MAX_LENGTH}
          disabled={busy}
          value={summary}
          onChange={(event) => setSummary(event.target.value)}
        />
      </Field>
      {Boolean(excerpt?.excerpts.length) && (
        <Stack gap={6}>
          <span className="text-13 text-meta">{t("memory.excerpts")}</span>
          {excerpt?.excerpts.map((text, index) => (
            <button
              key={`${index}-${text.slice(0, 24)}`}
              type="button"
              disabled={busy}
              onClick={() => insert(text)}
              className="flex cursor-pointer items-start gap-8 rounded-menu border border-line bg-surface px-10 py-6 text-left text-13 text-text hover:border-line-strong disabled:cursor-default"
            >
              <Icon name="plus" size={13} className="mt-2 text-meta" />
              {text}
            </button>
          ))}
        </Stack>
      )}
      <Field label={t("memory.rationale")} qualifier={t("memory.optional")}>
        <TextArea
          rows={2}
          maxLength={RATIONALE_MAX_LENGTH}
          disabled={busy}
          value={rationale}
          onChange={(event) => setRationale(event.target.value)}
        />
      </Field>
      <Hint>
        {t("memory.linked")}{" "}
        <Code size={12} color="meta">
          {turnId}
        </Code>
      </Hint>
      {Boolean(error) && <ErrorBlock error={error} />}
    </Modal>
  );
}

export function SaveMemory({
  turnId,
  content,
  excerpt,
}: {
  turnId: string;
  content: string;
  excerpt?: PalaiaExcerpt;
}) {
  const t = useTranslations("workbench");
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<CreateMemoryResponse | null>(null);
  return (
    <>
      <TextLink icon="plus" onClick={() => setOpen(true)}>
        {t("memory.save")}
      </TextLink>
      {open && !saved && (
        <SaveDialog
          turnId={turnId}
          content={content}
          excerpt={excerpt}
          onClose={() => setOpen(false)}
          onSaved={setSaved}
        />
      )}
      {open && saved && (
        <Saved
          saved={saved}
          onClose={() => {
            setOpen(false);
            setSaved(null);
          }}
        />
      )}
    </>
  );
}

/** Replaces the save action when Palaia already kept this turn. */
export function AutoPromoted({
  memoryId,
  kind,
  onDiscarded,
}: {
  memoryId: string;
  kind: MemorableKind;
  onDiscarded: () => void;
}) {
  const t = useTranslations("workbench");
  return (
    <Row gap={8}>
      <span className="text-13 text-meta">
        {t("memory.auto", { kind: t(`memory.kind_value.${kind}`) })}
      </span>
      <Code size={12} color="meta">
        {memoryId.length > 12 ? `${memoryId.slice(0, 12)}…` : memoryId}
      </Code>
      <TextLink href={memoryHref(memoryId)}>{t("memory.view")}</TextLink>
      <ConfirmAction
        level={1}
        tone="down"
        title={t("memory.discard_title")}
        confirmLabel={t("memory.discard")}
        onConfirm={async () => {
          await deleteMemory(memoryId, "discarded-from-chat");
          onDiscarded();
        }}
        trigger={({ start, busy }) => (
          <TextLink disabled={busy} onClick={start}>
            {t("memory.discard")}
          </TextLink>
        )}
      >
        <span className="text-14 leading-[1.5] text-text">
          {t("memory.discard_body")}
        </span>
      </ConfirmAction>
    </Row>
  );
}
