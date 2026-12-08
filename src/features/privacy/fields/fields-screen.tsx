"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import {
  Button,
  EmptyState,
  ErrorBlock,
  Field,
  Hint,
  InlineNotice,
  Page,
  PageHeader,
  Pane,
  Select,
  Skeleton,
  Spacer,
  Status,
  StatusSign,
  TextLink,
} from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  ApiError,
  decideFieldClassification,
  type FieldBulkFilter,
  type FieldBulkResult,
  type FieldBulkUndoResult,
  type FieldClassificationAction,
  type FieldClassificationItem,
  type FieldClassificationStatus,
  getLatestFieldBulk,
  listFieldClassifications,
  listLegacyFieldEntries,
  previewFieldBulkConfirm,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { FIELDS_LEGACY_PATH, FIELDS_PATH, fieldsHref } from "../paths";
import {
  conflictEntry,
  isOverridable,
  listDeclaredPlugins,
  overrideFieldClassification,
} from "./api";
import {
  BulkAcceptModal,
  BulkReceipt,
  UndoBulk,
  UndoReceipt,
} from "./bulk-accept";
import {
  DeclaredPlugins,
  DeclaredReceipt,
  type DeclaredReceiptState,
} from "./declared-plugins";
import { FieldRow } from "./field-row";
import {
  type FieldGroup,
  groupFields,
  scopeText,
  STATUS_ORDER,
  STATUS_TONE,
} from "./field-text";
import { RecomputeAction } from "./recompute-action";

type Notice =
  | { kind: "saved" | "overridden"; entry: string }
  | {
      kind:
        | "stale"
        | "gone"
        | "invalid"
        | "not_allowed"
        | "overridable"
        | "override_not_applicable";
    }
  | { kind: "legacy"; entry: string }
  | { kind: "error"; error: unknown };

type Decided = { itemId: string; notice: Notice };

function noticeOf(error: unknown): Notice {
  if (!(error instanceof ApiError)) return { kind: "error", error };
  if (error.status === 404) return { kind: "gone" };
  if (error.status !== 409) return { kind: "error", error };
  if (error.code === "covered_by_legacy") {
    return { kind: "legacy", entry: conflictEntry(error) };
  }
  if (error.code === "invalid_field") return { kind: "invalid" };
  if (isOverridable(error)) return { kind: "overridable" };
  if (error.code === "override_not_applicable") {
    return { kind: "override_not_applicable" };
  }
  if (error.code === "action_not_allowed") return { kind: "not_allowed" };
  return { kind: "stale" };
}

function NoticeView({ notice }: { notice: Notice }) {
  const t = useTranslations("privacy_fields");
  switch (notice.kind) {
    case "saved":
      return (
        <Status tone="ok">{t("notice.saved", { entry: notice.entry })}</Status>
      );
    case "overridden":
      return (
        <Status tone="ok">
          {t("notice.overridden", { entry: notice.entry })}
        </Status>
      );
    case "legacy":
      return (
        <InlineNotice
          tone="warn"
          title={t("notice.legacy", { entry: notice.entry })}
          actions={
            <TextLink href={FIELDS_LEGACY_PATH}>
              {t("legacy_cover.convert")}
            </TextLink>
          }
        />
      );
    case "error":
      return <ErrorBlock what={t("error.decision")} error={notice.error} />;
    default:
      return <InlineNotice tone="warn" title={t(`notice.${notice.kind}`)} />;
  }
}

function StatusNav({
  status,
  tool,
  counts,
}: {
  status: FieldClassificationStatus;
  tool: string | null;
  counts: Record<FieldClassificationStatus, number> | undefined;
}) {
  const t = useTranslations("privacy_fields");
  return (
    <nav
      aria-label={t("filter.status_nav")}
      className="flex min-w-0 flex-col gap-2"
    >
      {STATUS_ORDER.map((value) => {
        const current = value === status;
        // No longer offered: stays reachable only while old entries exist.
        if (value === "rejected" && !current && !counts?.rejected) return null;
        const tone = STATUS_TONE[value];
        return (
          <Link
            key={value}
            href={fieldsHref(value, tool)}
            aria-current={current ? "true" : "false"}
            className={cn(
              "box-content flex h-34 items-center gap-8 rounded-menu border px-10 py-0 no-underline hover:bg-lit",
              current
                ? "border-line bg-lit"
                : "border-transparent bg-transparent",
            )}
          >
            {tone ? <StatusSign tone={tone} /> : <span className="w-6" />}
            <span
              className={cn(
                "flex-1 text-14",
                current ? "text-ink" : "text-text",
              )}
            >
              {t(`field_status.${value}`)}
            </span>
            <span className="text-12 text-meta tabular-nums">
              {counts?.[value] ?? ""}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

function GroupPane({
  group,
  status,
  highlighted,
  busy,
  decided,
  onDecide,
  onOverride,
  onBulk,
}: {
  group: FieldGroup;
  status: FieldClassificationStatus;
  highlighted: string | null;
  busy: Record<string, FieldClassificationAction>;
  decided: Decided | null;
  onDecide: (
    item: FieldClassificationItem,
    action: FieldClassificationAction,
  ) => void;
  onOverride: (item: FieldClassificationItem) => Promise<unknown>;
  onBulk: (filter: FieldBulkFilter) => void;
}) {
  const t = useTranslations("privacy_fields");
  const suggested = status === "suggested";
  const count = group.items.length;
  return (
    <Pane
      flush
      title={t("group.title", {
        tool: group.toolName,
        scope: scopeText(group, t),
      })}
      description={
        suggested
          ? t("group.suggestion_count", { count })
          : t("group.field_count", { count })
      }
      actions={
        suggested && count > 1 ? (
          <Button
            size={32}
            variant="ghost"
            onClick={() =>
              onBulk({
                status: "suggested",
                tool: group.toolName,
                scope: group.scope,
              })
            }
          >
            {t("button.accept_group", { count })}
          </Button>
        ) : undefined
      }
    >
      {group.items.map((item) => (
        <FieldRow
          key={item.id}
          item={item}
          busyAction={busy[item.id] ?? null}
          highlighted={item.id === highlighted}
          notice={
            decided?.itemId === item.id ? (
              <NoticeView notice={decided.notice} />
            ) : undefined
          }
          onDecide={onDecide}
          onOverride={onOverride}
        />
      ))}
    </Pane>
  );
}

export type FieldsScreenProps = {
  status: FieldClassificationStatus;
  tool: string | null;
  /** Row a deep link points at. */
  field: string | null;
};

function computedAgo(
  iso: string,
  now: Date,
  t: ReturnType<typeof useTranslations>,
  format: ReturnType<typeof useFormatter>,
): string {
  const minutes = Math.floor(
    (now.getTime() - new Date(iso).getTime()) / 60_000,
  );
  if (minutes >= 0 && minutes < 60) {
    return t("computed.minutes_ago", { count: minutes });
  }
  return format.relativeTime(new Date(iso), { now, style: "short" });
}

/** In the catalog's order: clarification, conflict, revoked auto-approvals. */
function attentionOf(
  counts: Record<FieldClassificationStatus, number>,
  t: ReturnType<typeof useTranslations>,
): string | undefined {
  const { needs_clarification, confirmed_conflict, auto_revoked } = counts;
  if (needs_clarification > 0) {
    return t("situation.needs_clarification", { count: needs_clarification });
  }
  if (confirmed_conflict > 0) {
    return t("situation.confirmed_conflict", { count: confirmed_conflict });
  }
  if (auto_revoked > 0) {
    return t("situation.auto_revoked", { count: auto_revoked });
  }
  return undefined;
}

export function FieldsScreen({ status, tool, field }: FieldsScreenProps) {
  const t = useTranslations("privacy_fields");
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const router = useRouter();

  const filterKey = `${status}:${tool ?? ""}`;
  const list = useResource(
    () =>
      listFieldClassifications({ status, ...(tool ? { tool } : {}) }).then(
        (data) => ({ data, key: filterKey, tool }),
      ),
    [filterKey],
  );
  const legacy = useResource(listLegacyFieldEntries);
  const latest = useResource(getLatestFieldBulk);
  const declared = useResource(listDeclaredPlugins);
  const allFields = useResource(() => listFieldClassifications());
  const breakdown = useResource(
    () =>
      previewFieldBulkConfirm({
        status: "suggested",
        ...(tool ? { tool } : {}),
      }),
    [tool],
  );

  const [busy, setBusy] = useState<Record<string, FieldClassificationAction>>(
    {},
  );
  const [decided, setDecided] = useState<Decided | null>(null);
  const [bulkFilter, setBulkFilter] = useState<FieldBulkFilter | null>(null);
  const [lastFilter, setLastFilter] = useState<FieldBulkFilter | null>(null);
  const [bulkResult, setBulkResult] = useState<FieldBulkResult | null>(null);
  const [undoResult, setUndoResult] = useState<FieldBulkUndoResult | null>(
    null,
  );
  const [undoRejected, setUndoRejected] = useState<
    "undo_not_latest" | "undo_already" | null
  >(null);
  const [recomputed, setRecomputed] = useState(false);
  const [declaredReceipt, setDeclaredReceipt] =
    useState<DeclaredReceiptState | null>(null);

  const current = list.data?.key === filterKey ? list.data.data : undefined;
  const counts = list.data?.data.counts;
  const groups = useMemo(() => groupFields(current?.items ?? []), [current]);
  const suggestedTotal = counts?.suggested ?? 0;

  const tools = useMemo(() => {
    const names = new Set(allFields.data?.items.map((i) => i.toolName));
    if (tool) names.add(tool);
    return [...names].sort();
  }, [allFields.data, tool]);

  const refresh = async () => {
    await Promise.all([
      list.reload(),
      breakdown.reload(),
      latest.reload(),
      declared.reload(),
    ]);
  };

  const decide = async (
    item: FieldClassificationItem,
    action: FieldClassificationAction,
  ) => {
    setBusy((value) => ({ ...value, [item.id]: action }));
    setDecided(null);
    await decideFieldClassification(item.id, action, item.fingerprint)
      .then(async (result) => {
        setDecided({
          itemId: item.id,
          notice: { kind: "saved", entry: item.configEntry },
        });
        await refresh();
        return result;
      })
      .catch(async (error: unknown) => {
        const notice = noticeOf(error);
        setDecided({ itemId: item.id, notice });
        if (notice.kind !== "error") await refresh();
      });
    setBusy(({ [item.id]: _done, ...rest }) => rest);
  };

  /** "Release anyway": a refusal other than a changed field stays in the
   *  dialog. */
  const override = (item: FieldClassificationItem) => {
    setDecided(null);
    return overrideFieldClassification(item.id, item.fingerprint)
      .then(async (result) => {
        setDecided({
          itemId: item.id,
          notice: { kind: "overridden", entry: item.configEntry },
        });
        await refresh();
        return result;
      })
      .catch(async (error: unknown) => {
        const notice = noticeOf(error);
        if (notice.kind === "error") throw error;
        setDecided({ itemId: item.id, notice });
        await refresh();
        return null;
      });
  };

  const declarationAccepted = (state: DeclaredReceiptState) => {
    setBulkResult(null);
    setUndoResult(null);
    setUndoRejected(null);
    setDeclaredReceipt(state);
    void refresh();
  };

  const openBulk = (filter: FieldBulkFilter) => {
    setDeclaredReceipt(null);
    setBulkResult(null);
    setUndoResult(null);
    setUndoRejected(null);
    setLastFilter(filter);
    setBulkFilter(filter);
  };

  const bulkDone = (result: FieldBulkResult) => {
    setBulkFilter(null);
    setBulkResult(result);
    void refresh();
  };

  const undone = (result: FieldBulkUndoResult) => {
    setBulkResult(null);
    setDeclaredReceipt(null);
    setUndoResult(result);
    void refresh();
  };

  const undoRefused = (key: "undo_not_latest" | "undo_already") => {
    setUndoRejected(key);
    void latest.reload();
  };

  const recomputeDone = async () => {
    await refresh();
    setRecomputed(true);
  };

  const orphan =
    decided && !current?.items.some((item) => item.id === decided.itemId)
      ? decided
      : null;
  const computedAt = current?.computedAt ?? list.data?.data.computedAt;
  const byReason = breakdown.data?.byReason ?? {};
  const known = byReason["known_non_personal"] ?? 0;
  const schema = byReason["haiku"] ?? 0;
  const undoControl = latest.data ? (
    <UndoBulk batch={latest.data} onUndone={undone} onRejected={undoRefused} />
  ) : null;
  // Counts follow the tool filter, not the status.
  const situationCounts =
    list.error == null && list.data?.tool === tool
      ? list.data.data.counts
      : undefined;

  return (
    <Page>
      <PageHeader
        title={t("page.title")}
        breadcrumbs={[
          { label: t("page.section") },
          { label: t("page.title"), href: FIELDS_PATH },
        ]}
        situation={
          situationCounts &&
          (computedAt
            ? {
                context: t("situation.count", {
                  count: situationCounts.suggested,
                }),
                attention: attentionOf(situationCounts, t),
              }
            : { context: t("situation.not_computed") })
        }
        description={t("page.description")}
        actions={
          <>
            <Button variant="ghost" href={FIELDS_LEGACY_PATH}>
              {legacy.data
                ? t("button.legacy_count", {
                    count: legacy.data.entries.length,
                  })
                : t("button.legacy")}
            </Button>
            <RecomputeAction onDone={recomputeDone} />
          </>
        }
        meta={
          (list.data || recomputed) && (
            <>
              <span className="text-13 text-meta">
                {computedAt
                  ? t("computed.last", {
                      when: computedAgo(computedAt, now, t, format),
                    })
                  : t("computed.never")}
              </span>
              {recomputed && (
                <Status tone="ok">{t("notice.recompute_done")}</Status>
              )}
            </>
          )
        }
      />

      <div className="grid grid-cols-1 items-start gap-20 lg:grid-cols-[250px_minmax(0,1fr)]">
        <section className="glass box-content min-w-0 overflow-hidden rounded-panel border border-line shadow-lit">
          <div className="flex flex-col gap-16 p-8">
            <StatusNav status={status} tool={tool} counts={counts} />
            <div className="mt-10">
              <Field label={t("filter.tool")}>
                <Select
                  value={tool ?? ""}
                  onChange={(value) =>
                    router.push(fieldsHref(status, value || null))
                  }
                  options={[
                    { value: "", label: t("filter.all_tools") },
                    ...tools.map((name) => ({
                      value: name,
                      label: name,
                      mono: true,
                    })),
                  ]}
                />
              </Field>
            </div>
          </div>
        </section>

        <div className="flex min-w-0 flex-col gap-16">
          <div className="glass flex flex-wrap items-center gap-12 rounded-12 border border-line px-16 py-12">
            <span className="text-14 text-ink">
              {t("summary.suggestion_count", { count: suggestedTotal })}
            </span>
            {known + schema > 0 && (
              <Hint>
                {[
                  known > 0 && t("summary.known", { count: known }),
                  schema > 0 && t("summary.schema", { count: schema }),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Hint>
            )}
            <Spacer />
            {undoControl}
            <Button
              size={32}
              variant="primary"
              disabled={suggestedTotal === 0}
              onClick={() =>
                openBulk({ status: "suggested", ...(tool ? { tool } : {}) })
              }
            >
              {t("button.accept_suggestions")}
            </Button>
          </div>

          {bulkResult && (
            <BulkReceipt
              result={bulkResult}
              action={bulkResult.batchId ? undoControl : undefined}
              onRerun={() =>
                openBulk(
                  lastFilter ?? {
                    status: "suggested",
                    ...(tool ? { tool } : {}),
                  },
                )
              }
            />
          )}
          {declaredReceipt && (
            <DeclaredReceipt
              receipt={declaredReceipt}
              action={declaredReceipt.result.batchId ? undoControl : undefined}
            />
          )}
          {undoResult && <UndoReceipt result={undoResult} />}
          {undoRejected && (
            <InlineNotice tone="warn" title={t(`notice.${undoRejected}`)} />
          )}
          <DeclaredPlugins
            plugins={declared.data}
            error={declared.error}
            onRetry={() => void declared.reload()}
            onAccepted={declarationAccepted}
          />
          {orphan && <NoticeView notice={orphan.notice} />}

          {!current && list.loading && <Skeleton height={220} />}
          {!current && !list.loading && list.error != null && (
            <ErrorBlock
              title={t("error.list")}
              error={list.error}
              onRetry={() => void list.reload()}
            />
          )}
          {current && groups.length === 0 && (
            <EmptyState message={t("empty.status")} />
          )}
          {groups.map((group) => (
            <GroupPane
              key={group.key}
              group={group}
              status={status}
              highlighted={field}
              busy={busy}
              decided={decided}
              onDecide={(item, action) => void decide(item, action)}
              onOverride={override}
              onBulk={openBulk}
            />
          ))}
        </div>
      </div>

      {bulkFilter && (
        <BulkAcceptModal
          filter={bulkFilter}
          onCancel={() => setBulkFilter(null)}
          onDone={bulkDone}
        />
      )}
    </Page>
  );
}
