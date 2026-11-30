"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  ConfirmAction,
  CopyValue,
  ErrorBlock,
  Fact,
  FactGrid,
  Field,
  Hint,
  Pane,
  Prose,
  Row,
  Select,
  Skeleton,
  Stack,
  TextArea,
  TextInput,
} from "@/components/ui";
import {
  ApiError,
  getMemory,
  getMemoryAudit,
  getMemoryExcerpts,
  type MemorableKind,
  type MemorableKnowledgeNode,
  type UpdateMemoryRequest,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { patchMemory, removeMemory } from "../knowledge-api";
import { CharCount } from "../shared/char-count";
import { clip, Quote } from "../shared/memory-quote";
import { KnowledgePage, useKnowledgeCrumbs } from "../shared/page-shell";
import { SourceFailure } from "../shared/source-failure";
import { useKnowledgeFormat } from "../shared/use-knowledge-format";
import { MemoryAudit } from "./memory-audit";
import { MemoryExcerpts } from "./memory-excerpts";
import { LIMIT, MEMORY_KINDS } from "./memory-kinds";
import { MemoryOwners } from "./memory-owners";
import { MemoryRecheck } from "./memory-recheck";

export function MemoryDetailScreen({ id }: { id: string }) {
  const t = useTranslations("memories");
  const crumbs = useKnowledgeCrumbs();
  const router = useRouter();
  const memory = useResource(() => getMemory(id), [id]);
  const audit = useResource(() => getMemoryAudit(id), [id]);
  const excerpts = useResource(() => getMemoryExcerpts(id), [id]);
  const [editing, setEditing] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");

  const list = { label: t("title.list"), href: "/knowledge/memories" };
  const node = memory.data;
  const title = node ? clip(node.props.summary, 80) : t("title.detail");

  if (memory.error !== undefined && !node) {
    const missing =
      memory.error instanceof ApiError && memory.error.status === 404;
    return (
      <KnowledgePage
        breadcrumbs={[crumbs.root, list, { label: t("title.detail") }]}
        title={t("title.detail")}
      >
        {missing ? (
          <ErrorBlock
            title={t("title.detail")}
            what={t("error.not_found")}
            todo={t("error.not_found_todo")}
            action={{ label: t("button.back_to_list"), href: list.href }}
          />
        ) : (
          <SourceFailure
            error={memory.error}
            title={t("title.detail")}
            onRetry={() => void memory.reload()}
          />
        )}
      </KnowledgePage>
    );
  }

  const remove = () =>
    removeMemory(id, deleteReason.trim() || undefined).then(() =>
      router.push(list.href),
    );

  return (
    <KnowledgePage
      breadcrumbs={[crumbs.root, list, { label: title }]}
      title={title}
      actions={
        node && (
          <>
            <Button
              size={32}
              disabled={editing}
              onClick={() => setEditing(true)}
            >
              {t("button.edit")}
            </Button>
            <ConfirmAction
              level={1}
              tone="down"
              title={t("confirm.delete_title")}
              confirmLabel={t("confirm.delete_confirm")}
              onConfirm={remove}
              trigger={({ start }) => (
                <Button size={32} variant="danger" onClick={start}>
                  {t("button.delete")}
                </Button>
              )}
            >
              <Stack>
                <Quote>{clip(node.props.summary)}</Quote>
                <Prose>{t("confirm.delete_body")}</Prose>
                <Field
                  label={t("field.audit_reason")}
                  aside={<CharCount value={deleteReason} max={LIMIT.reason} />}
                >
                  <TextInput
                    value={deleteReason}
                    maxLength={LIMIT.reason}
                    onChange={(event) => setDeleteReason(event.target.value)}
                  />
                </Field>
              </Stack>
            </ConfirmAction>
          </>
        )
      }
    >
      {!node ? (
        <Pane title={t("title.content")}>
          <Stack>
            <Skeleton height={20} width="70%" />
            <Skeleton height={14} width="40%" />
          </Stack>
        </Pane>
      ) : editing ? (
        <MemoryEditor
          node={node}
          onCancel={() => setEditing(false)}
          onSaved={(updated) => {
            memory.mutate(updated);
            setEditing(false);
            void audit.reload();
          }}
        />
      ) : (
        <MemoryContent node={node} />
      )}

      <MemoryExcerpts
        memoryId={id}
        excerpts={excerpts}
        onSaved={() => {
          void excerpts.reload();
          void audit.reload();
        }}
      />

      {node && (
        <Pane
          title={t("title.owners")}
          description={t("owner.description", {
            count: node.props.acl_owners.length,
          })}
        >
          <MemoryOwners
            memoryId={id}
            owners={node.props.acl_owners}
            onChanged={(owners) => {
              memory.mutate({
                ...node,
                props: { ...node.props, acl_owners: owners },
              });
              void audit.reload();
            }}
          />
        </Pane>
      )}

      <MemoryRecheck memoryId={id} />
      <MemoryAudit audit={audit} />
    </KnowledgePage>
  );
}

function MemoryContent({ node }: { node: MemorableKnowledgeNode }) {
  const t = useTranslations("memories");
  const tk = useTranslations("knowledge");
  const format = useKnowledgeFormat();
  return (
    <Pane title={t("title.content")}>
      <Stack gap={16}>
        <FactGrid columns={4}>
          <Fact label={t("column.kind")}>
            <Code>
              {tk.has(`kind.${node.props.kind}`)
                ? tk(`kind.${node.props.kind}`)
                : node.props.kind}
            </Code>
          </Fact>
          <Fact label={t("column.significance")}>
            {node.props.significance === undefined
              ? "–"
              : format.decimal(node.props.significance)}
          </Fact>
          <Fact label={t("column.created")}>
            {format.dateTime(node.props.created_at)}
          </Fact>
          <Fact label={t("column.created_by")}>
            <Code>{node.props.created_by}</Code>
          </Fact>
        </FactGrid>
        <Fact label={t("column.summary")}>{node.props.summary}</Fact>
        <Fact label={t("column.rationale")}>
          {node.props.rationale ?? <Hint>{t("detail.no_rationale")}</Hint>}
        </Fact>
        <Fact label={t("column.id")}>
          <CopyValue value={node.id} label={t("column.id_copy")} />
        </Fact>
      </Stack>
    </Pane>
  );
}

function MemoryEditor({
  node,
  onCancel,
  onSaved,
}: {
  node: MemorableKnowledgeNode;
  onCancel: () => void;
  onSaved: (updated: MemorableKnowledgeNode) => void;
}) {
  const t = useTranslations("memories");
  const tk = useTranslations("knowledge");
  const [kind, setKind] = useState<MemorableKind>(node.props.kind);
  const [summary, setSummary] = useState(node.props.summary);
  const [rationale, setRationale] = useState(node.props.rationale ?? "");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);

  const trimmedSummary = summary.trim();
  const trimmedRationale = rationale.trim();

  const patch: UpdateMemoryRequest = {
    ...(kind === node.props.kind ? {} : { kind }),
    ...(trimmedSummary === node.props.summary
      ? {}
      : { summary: trimmedSummary }),
    ...(trimmedRationale === (node.props.rationale ?? "")
      ? {}
      : { rationale: trimmedRationale || null }),
  };
  const changed = Object.keys(patch).length > 0;

  const save = async () => {
    setBusy(true);
    setError(undefined);
    await patchMemory(node.id, {
      ...patch,
      ...(reason.trim() ? { reason: reason.trim() } : {}),
    })
      .then((updated) => {
        onSaved(updated);
        return updated;
      })
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  };

  return (
    <Pane title={t("title.edit")}>
      <Stack>
        <Field label={t("column.kind")} required>
          <Select
            value={kind}
            onChange={setKind}
            options={MEMORY_KINDS.map((value) => ({
              value,
              label: tk(`kind.${value}`),
              mono: true,
            }))}
            className="w-180"
          />
        </Field>
        <Field
          label={t("column.summary")}
          required
          aside={<CharCount value={summary} max={LIMIT.summary} />}
          error={
            trimmedSummary.length === 0
              ? t("error.summary_required")
              : undefined
          }
        >
          <TextArea
            value={summary}
            rows={3}
            maxLength={LIMIT.summary}
            onChange={(event) => setSummary(event.target.value)}
          />
        </Field>
        <Field
          label={t("column.rationale")}
          hint={t("detail.rationale_hint")}
          aside={<CharCount value={rationale} max={LIMIT.rationale} />}
        >
          <TextArea
            value={rationale}
            rows={4}
            maxLength={LIMIT.rationale}
            onChange={(event) => setRationale(event.target.value)}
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
            variant="primary"
            loading={busy}
            disabled={!changed || trimmedSummary.length === 0}
            onClick={() => void save()}
          >
            {t("button.save")}
          </Button>
          <Button variant="ghost" disabled={busy} onClick={onCancel}>
            {t("button.cancel")}
          </Button>
          {!changed && <Hint>{t("detail.no_changes")}</Hint>}
        </Row>
      </Stack>
    </Pane>
  );
}
