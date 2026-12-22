"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  DegradedSection,
  EmptyState,
  ErrorBlock,
  Hint,
  Page,
  PageHeader,
  Pane,
  Row,
  Segmented,
  Spacer,
  Status,
  Table,
  TableScroll,
  TableSkeletonRows,
  Th,
} from "@/components/ui";
import { createBuilderDraft, listBuilderDrafts } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { DraftRow } from "./draft-row";
import {
  DRAFT_SCOPES,
  type DraftScope,
  draftScopeHref,
  quotaOrDefault,
  visibleDrafts,
} from "./draft-scope";
import { ImportBundleModal } from "./import-bundle-modal";

export function DraftListScreen({ scope }: { scope: DraftScope }) {
  const t = useTranslations("builder");
  const router = useRouter();
  const active = useResource(() => listBuilderDrafts({ scope: "active" }), []);
  const deleted = useResource(
    () => listBuilderDrafts({ scope: "deleted" }),
    [],
  );
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<unknown>(undefined);
  const [importing, setImporting] = useState(false);

  const activeItems = active.data?.items ?? [];
  const deletedItems = deleted.data?.items ?? [];
  const quota = quotaOrDefault(active.data?.quota, activeItems.length);
  const counts: Record<DraftScope, number | undefined> = {
    draft: active.data
      ? visibleDrafts(activeItems, [], "draft").length
      : undefined,
    published: active.data
      ? visibleDrafts(activeItems, [], "published").length
      : undefined,
    deleted: deleted.data ? deletedItems.length : undefined,
  };
  const rows = visibleDrafts(activeItems, deletedItems, scope);
  const source = scope === "deleted" ? deleted : active;

  const reload = () => Promise.all([active.reload(), deleted.reload()]);

  const create = async () => {
    setCreating(true);
    setCreateError(undefined);
    await createBuilderDraft({ name: t("list.default_name") })
      .then(({ draft }) => {
        router.push(`/capabilities/builder/${encodeURIComponent(draft.id)}`);
        return draft;
      })
      .catch((cause: unknown) => {
        setCreateError(cause);
        setCreating(false);
      });
  };

  return (
    <Page>
      <PageHeader
        title={t("list.title")}
        breadcrumbs={[
          { label: t("breadcrumb.capabilities") },
          { label: t("breadcrumb.builder"), href: "/capabilities/builder" },
        ]}
        description={t("list.description")}
        actions={
          <>
            <Button
              variant="ghost"
              icon="upload"
              onClick={() => setImporting(true)}
            >
              {t("button.import_bundle")}
            </Button>
            <Button
              variant="primary"
              icon="plus"
              loading={creating}
              disabled={quota.exceeded}
              title={quota.exceeded ? t("list.quota_blocked") : undefined}
              onClick={() => void create()}
            >
              {t("button.new_agent")}
            </Button>
          </>
        }
      />
      <Row gap={14}>
        <Segmented
          aria-label={t("list.scope_label")}
          value={scope}
          onChange={(next) => router.push(draftScopeHref(next))}
          options={DRAFT_SCOPES.map((value) => ({
            value,
            label: t(`scope.${value}`),
            count: counts[value] ?? "–",
          }))}
        />
        <Spacer />
        {quota.exceeded ? (
          <Status tone="down">{t("quota.exceeded")}</Status>
        ) : quota.warning ? (
          <Status tone="warn">{t("quota.warning")}</Status>
        ) : null}
        <Hint className="tabular-nums">
          {t("quota.detail", {
            used: quota.used,
            cap: quota.cap,
            warnAt: quota.warnAt,
          })}
        </Hint>
      </Row>
      {quota.exceeded && <Hint>{t("list.quota_blocked")}</Hint>}
      {Boolean(createError) && (
        <ErrorBlock
          title={t("error.create_failed")}
          error={createError}
          onRetry={() => void create()}
        />
      )}
      {source.error && !source.data ? (
        scope === "deleted" ? (
          <DegradedSection
            title={t("scope.deleted")}
            reason={t("error.deleted_unavailable")}
            onRetry={() => void deleted.reload()}
          />
        ) : (
          <ErrorBlock
            title={t("error.list_failed")}
            error={source.error}
            onRetry={() => void active.reload()}
          />
        )
      ) : !source.loading && rows.length === 0 ? (
        <EmptyState
          title={t(`scope.${scope}`)}
          message={t(`list.empty_${scope}_title`)}
          hint={t(`list.empty_${scope}_hint`)}
        />
      ) : (
        <Pane flush>
          <TableScroll>
            <Table rowHeight={52} className="min-w-860">
              <thead>
                <tr>
                  <Th>{t("column.name")}</Th>
                  <Th className="w-140">{t("column.status")}</Th>
                  <Th className="w-200">{t("column.model")}</Th>
                  <Th className="w-140">{t("column.updated")}</Th>
                  <Th className="w-160" aria-label={t("column.actions")} />
                </tr>
              </thead>
              <tbody>
                {source.loading && !source.data ? (
                  <TableSkeletonRows rows={4} columns={5} />
                ) : (
                  rows.map((draft) => (
                    <DraftRow
                      key={draft.id}
                      draft={draft}
                      deleted={scope === "deleted"}
                      onChanged={reload}
                    />
                  ))
                )}
              </tbody>
            </Table>
          </TableScroll>
        </Pane>
      )}
      <Hint>{t("list.footer")}</Hint>
      <ImportBundleModal
        open={importing}
        onClose={() => setImporting(false)}
        onImported={(result) => {
          setImporting(false);
          if (result.draft_id) {
            router.push(
              `/capabilities/builder/${encodeURIComponent(result.draft_id)}`,
            );
            return;
          }
          void reload();
        }}
      />
    </Page>
  );
}
