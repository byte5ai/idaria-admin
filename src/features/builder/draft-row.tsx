"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ConfirmAction,
  ErrorBlock,
  Field,
  Hint,
  Menu,
  Mono,
  Prose,
  Status,
  type StatusTone,
  Td,
  TextInput,
  Tr,
} from "@/components/ui";
import {
  deleteBuilderDraft,
  purgeBuilderDraft,
  restoreBuilderDraft,
  updateBuilderDraft,
} from "@/lib/core/api";
import type { DraftStatus, DraftSummary } from "@/lib/core/builder-types";

import { modelShortLabel } from "./draft-scope";
import { useDraftExport } from "./use-draft-export";

const STATUS_TONE: Record<DraftStatus, StatusTone> = {
  draft: "neutral",
  published: "ok",
  archived: "rest",
};

function useRelativeTime() {
  const t = useTranslations("builder");
  const format = useFormatter();
  return (timestamp: number) => {
    const minutes = Math.floor((Date.now() - timestamp) / 60_000);
    if (minutes < 1) return t("relative.now");
    if (minutes < 60) return t("relative.minutes", { count: minutes });
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return t("relative.hours", { count: hours });
    const days = Math.floor(hours / 24);
    if (days < 7) return t("relative.days", { count: days });
    return format.dateTime(new Date(timestamp), {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  };
}

export function DraftRow({
  draft,
  deleted,
  onChanged,
}: {
  draft: DraftSummary;
  deleted: boolean;
  onChanged: () => Promise<unknown>;
}) {
  const t = useTranslations("builder");
  const router = useRouter();
  const relative = useRelativeTime();
  const exporter = useDraftExport(draft.id);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(draft.name);
  const [nameMissing, setNameMissing] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(undefined);
  const href = `/capabilities/builder/${encodeURIComponent(draft.id)}`;

  const cancelRename = () => {
    setEditing(false);
    setName(draft.name);
    setNameMissing(false);
  };

  const rename = async () => {
    const next = name.trim();
    if (!next) {
      setNameMissing(true);
      return;
    }
    if (next === draft.name) {
      cancelRename();
      return;
    }
    setPending(true);
    setError(undefined);
    await updateBuilderDraft(draft.id, { name: next })
      .then(() => {
        setEditing(false);
        return onChanged();
      })
      .catch((cause: unknown) => {
        setError(cause);
        setName(draft.name);
      })
      .finally(() => setPending(false));
  };

  const restore = async () => {
    setPending(true);
    setError(undefined);
    await restoreBuilderDraft(draft.id)
      .then(() => onChanged())
      .catch((cause: unknown) => setError(cause))
      .finally(() => setPending(false));
  };

  const rowError = error ?? exporter.error;

  return (
    <Tr muted={pending}>
      <Td strong>
        {editing ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void rename();
            }}
          >
            <Field error={nameMissing ? t("list.name_required") : undefined}>
              <TextInput
                aria-label={t("button.rename")}
                autoFocus
                value={name}
                maxLength={200}
                disabled={pending}
                onChange={(event) => {
                  setName(event.target.value);
                  setNameMissing(false);
                }}
                onBlur={() => void rename()}
                onKeyDown={(event) => {
                  if (event.key === "Escape") cancelRename();
                }}
              />
            </Field>
          </form>
        ) : (
          <div className="flex min-w-0 flex-col gap-2">
            {deleted ? (
              <span>{draft.name}</span>
            ) : (
              <Link href={href} className="text-ink no-underline">
                {draft.name}
              </Link>
            )}
            {draft.publishedAgentId && (
              <Mono size={12} color="meta">
                → {draft.publishedAgentId}
              </Mono>
            )}
          </div>
        )}
        {Boolean(rowError) && <ErrorBlock className="mt-8" error={rowError} />}
      </Td>
      <Td>
        <Status tone={STATUS_TONE[draft.status]}>
          {t(`status.${draft.status}`)}
        </Status>
      </Td>
      <Td>
        <Mono size={12} color="text">
          {modelShortLabel(draft.codegenModel)}
        </Mono>
      </Td>
      <Td>{relative(draft.updatedAt)}</Td>
      <Td align="right">
        {deleted ? (
          <div className="flex items-center justify-end gap-8">
            <Button
              size={32}
              icon="undo"
              loading={pending}
              onClick={() => void restore()}
            >
              {t("button.restore")}
            </Button>
            <ConfirmAction
              level={2}
              tone="down"
              title={t("purge.title", { name: draft.name })}
              confirmLabel={t("purge.confirm")}
              acknowledgeLabel={t("purge.acknowledge")}
              onConfirm={() => purgeBuilderDraft(draft.id).then(onChanged)}
              trigger={({ start }) => (
                <Menu
                  label={t("column.actions")}
                  items={[
                    {
                      label: t("button.purge"),
                      danger: true,
                      disabled: pending,
                      onSelect: start,
                    },
                  ]}
                />
              )}
            >
              <Prose>{t("purge.body")}</Prose>
            </ConfirmAction>
          </div>
        ) : (
          <div className="flex items-center justify-end gap-8">
            {exporter.busy && <Hint>{t("export.preparing")}</Hint>}
            <ConfirmAction
              level={1}
              title={t("delete.title", { name: draft.name })}
              confirmLabel={t("delete.confirm")}
              onConfirm={() => deleteBuilderDraft(draft.id).then(onChanged)}
              trigger={({ start }) => (
                <Menu
                  label={t("column.actions")}
                  items={[
                    {
                      label: t("button.open_workspace"),
                      icon: "arrow-right",
                      onSelect: () => router.push(href),
                    },
                    {
                      label: t("button.rename"),
                      onSelect: () => setEditing(true),
                    },
                    ...(draft.status === "published"
                      ? [
                          {
                            label: t("export.plugin"),
                            icon: "download" as const,
                            disabled: exporter.busy,
                            onSelect: () => void exporter.run("plugin"),
                          },
                          {
                            label: t("export.bundle"),
                            icon: "download" as const,
                            disabled: exporter.busy,
                            onSelect: () => void exporter.run("bundle"),
                          },
                        ]
                      : []),
                    {
                      label: t("button.delete"),
                      danger: true,
                      onSelect: start,
                    },
                  ]}
                />
              )}
            >
              <Prose>{t("delete.body")}</Prose>
            </ConfirmAction>
          </div>
        )}
      </Td>
    </Tr>
  );
}
