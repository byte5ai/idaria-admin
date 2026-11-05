"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  CopyButton,
  EmptyState,
  ErrorBlock,
  Field,
  Hint,
  Pane,
  Row,
  Select,
  Spacer,
  Stack,
  TextArea,
  TextInput,
} from "@/components/ui";
import type { ExcerptSource, PalaiaExcerptNode } from "@/lib/core/api";
import type { Resource } from "@/lib/use-resource";

import { patchMemoryExcerpt } from "../knowledge-api";
import { CharCount } from "../shared/char-count";
import { SourceFailure } from "../shared/source-failure";
import { useKnowledgeFormat } from "../shared/use-knowledge-format";
import { EXCERPT_SOURCES, LIMIT } from "./memory-kinds";

export type MemoryExcerptsProps = {
  memoryId: string;
  excerpts: Resource<{ items: PalaiaExcerptNode[] }>;
  onSaved: () => void;
};

export function MemoryExcerpts({
  memoryId,
  excerpts,
  onSaved,
}: MemoryExcerptsProps) {
  const t = useTranslations("memories");
  const [editing, setEditing] = useState<number | null>(null);
  const items = excerpts.data?.items ?? [];
  const reload = () => void excerpts.reload();

  if (excerpts.error !== undefined) {
    return (
      <SourceFailure
        error={excerpts.error}
        title={t("title.excerpts")}
        onRetry={reload}
      />
    );
  }
  if (!excerpts.loading && items.length === 0) {
    return (
      <EmptyState
        title={t("title.excerpts")}
        message={t("excerpt.none")}
        hint={t("excerpt.none_hint")}
      />
    );
  }

  return (
    <Pane title={t("title.excerpts")} description={t("excerpt.description")}>
      <Stack gap={16}>
        {items.map((excerpt) =>
          editing === excerpt.props.position ? (
            <ExcerptEditor
              key={excerpt.id}
              memoryId={memoryId}
              excerpt={excerpt}
              onCancel={() => setEditing(null)}
              onSaved={() => {
                setEditing(null);
                onSaved();
              }}
            />
          ) : (
            <ExcerptRow
              key={excerpt.id}
              excerpt={excerpt}
              onEdit={() => setEditing(excerpt.props.position)}
            />
          ),
        )}
      </Stack>
    </Pane>
  );
}

function ExcerptRow({
  excerpt,
  onEdit,
}: {
  excerpt: PalaiaExcerptNode;
  onEdit: () => void;
}) {
  const t = useTranslations("memories");
  const format = useKnowledgeFormat();
  return (
    <Stack gap={6}>
      <Row gap={10}>
        <Hint>
          {t("excerpt.position", { position: excerpt.props.position + 1 })}
        </Hint>
        <Code size={12} color="meta">
          {excerpt.props.source}
        </Code>
        <Hint>{format.dateTime(excerpt.props.created_at)}</Hint>
        <Spacer />
        <CopyButton value={excerpt.props.text} size={32} />
        <Button size={32} variant="ghost" onClick={onEdit}>
          {t("excerpt.edit")}
        </Button>
      </Row>
      <span className="text-14 leading-[1.5] text-ink">
        {excerpt.props.text}
      </span>
    </Stack>
  );
}

function ExcerptEditor({
  memoryId,
  excerpt,
  onCancel,
  onSaved,
}: {
  memoryId: string;
  excerpt: PalaiaExcerptNode;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("memories");
  const [text, setText] = useState(excerpt.props.text);
  const [source, setSource] = useState<ExcerptSource>(excerpt.props.source);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);

  const trimmed = text.trim();
  const changed =
    trimmed !== excerpt.props.text || source !== excerpt.props.source;

  const save = async () => {
    setBusy(true);
    setError(undefined);
    await patchMemoryExcerpt(memoryId, excerpt.props.position, {
      ...(trimmed === excerpt.props.text ? {} : { text: trimmed }),
      ...(source === excerpt.props.source ? {} : { source }),
      ...(reason.trim() ? { reason: reason.trim() } : {}),
    })
      .then((node) => {
        onSaved();
        return node;
      })
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  };

  return (
    <Stack>
      <Field
        label={t("excerpt.position", { position: excerpt.props.position + 1 })}
        required
        aside={<CharCount value={text} max={LIMIT.excerpt} />}
      >
        <TextArea
          value={text}
          rows={3}
          maxLength={LIMIT.excerpt}
          onChange={(event) => setText(event.target.value)}
        />
      </Field>
      <Field label={t("excerpt.source")}>
        <Select
          aria-label={t("excerpt.source")}
          value={source}
          onChange={setSource}
          options={EXCERPT_SOURCES.map((value) => ({
            value,
            label: value,
            mono: true,
          }))}
          className="w-180"
        />
      </Field>
      <Field
        label={t("field.audit_reason")}
        aside={<CharCount value={reason} max={LIMIT.reason} />}
      >
        <TextInput
          value={reason}
          maxLength={LIMIT.reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
      {error !== undefined && <ErrorBlock error={error} />}
      <Row>
        <Button
          size={32}
          variant="primary"
          loading={busy}
          disabled={trimmed.length === 0 || !changed}
          onClick={() => void save()}
        >
          {t("button.save_excerpt")}
        </Button>
        <Button size={32} variant="ghost" disabled={busy} onClick={onCancel}>
          {t("button.cancel")}
        </Button>
      </Row>
    </Stack>
  );
}
