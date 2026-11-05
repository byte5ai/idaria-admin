"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  EmptyState,
  Hint,
  InlineNotice,
  LoadMore,
  Pane,
  Table,
  TableScroll,
  TableSkeletonRows,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { listDatasets } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { KnowledgePage, useKnowledgeCrumbs } from "../shared/page-shell";
import { SourceFailure } from "../shared/source-failure";
import { useKnowledgeFormat } from "../shared/use-knowledge-format";
import { useQueryParams } from "../shared/use-query-param";
import { DatasetDetail } from "./dataset-detail";
import { fileColumns, LIST_PAGE } from "./dataset-helpers";
import { DatasetImport } from "./dataset-import";

export function DatasetsScreen() {
  const t = useTranslations("datasets");
  const crumbs = useKnowledgeCrumbs();
  const format = useKnowledgeFormat();
  const query = useQueryParams();
  const [pages, setPages] = useState(1);
  const [notice, setNotice] = useState<string | null>(null);

  const list = useResource(async () => {
    const results = await Promise.all(
      Array.from({ length: pages }, (_, page) =>
        listDatasets({ limit: LIST_PAGE, offset: page * LIST_PAGE }),
      ),
    );
    return {
      items: results.flatMap((result) => result.items),
      total: results[0]?.totalMatched,
      lastFull: (results.at(-1)?.items.length ?? 0) === LIST_PAGE,
    };
  }, [pages]);

  const items = list.data?.items ?? [];
  const total = list.data?.total;
  const selected = query.get("id");
  const hasMore =
    total !== undefined ? items.length < total : list.data?.lastFull === true;

  const detail = selected ? (
    <DatasetDetail
      key={selected}
      id={selected}
      onClose={() => query.set({ id: null })}
      onDeleted={(name) => {
        setNotice(t("notice.deleted", { name }));
        query.set({ id: null });
        void list.reload();
      }}
      onMissing={() => {
        query.set({ id: null });
        void list.reload();
      }}
    />
  ) : null;

  return (
    <KnowledgePage
      breadcrumbs={[crumbs.root, { label: t("title.page") }]}
      title={t("title.page")}
      description={t("description.page")}
      actions={
        <Button
          size={32}
          icon="refresh"
          loading={list.loading}
          onClick={() => void list.reload()}
        >
          {t("button.reload")}
        </Button>
      }
    >
      <DatasetImport
        onImported={(id) => {
          setNotice(null);
          void list.reload();
          query.set({ id });
        }}
      />

      {notice && (
        <InlineNotice
          tone="info"
          title={notice}
          onDismiss={() => setNotice(null)}
          dismissLabel={t("button.dismiss")}
        />
      )}

      {list.error !== undefined ? (
        <SourceFailure
          error={list.error}
          title={t("title.page")}
          unavailable={t("error.unavailable")}
          onRetry={() => void list.reload()}
        />
      ) : !list.loading && items.length === 0 ? (
        <EmptyState message={t("empty.none")} hint={t("empty.hint")} />
      ) : (
        <Pane
          flush
          title={t("title.list")}
          description={
            total !== undefined
              ? t("range", {
                  from: format.count(items.length > 0 ? 1 : 0),
                  to: format.count(items.length),
                  total: format.count(total),
                })
              : t("list.no_count")
          }
        >
          <TableScroll>
            <Table className="min-w-860">
              <thead>
                <tr>
                  <Th>{t("column.name")}</Th>
                  <Th>{t("column.source")}</Th>
                  <Th className="w-100" align="right">
                    {t("column.rows")}
                  </Th>
                  <Th className="w-100" align="right">
                    {t("column.columns")}
                  </Th>
                  <Th className="w-170">{t("column.imported")}</Th>
                </tr>
              </thead>
              <tbody>
                {list.loading && items.length === 0 ? (
                  <TableSkeletonRows columns={5} rows={3} />
                ) : (
                  items.map((item) => (
                    <Tr
                      key={item.id}
                      selected={item.id === selected}
                      detail={item.id === selected ? detail : undefined}
                      onClick={() =>
                        query.set({ id: item.id === selected ? null : item.id })
                      }
                    >
                      <Td strong>{item.name}</Td>
                      <Td>
                        <Code size={12} color="text">
                          {item.sourceFileName}
                        </Code>
                      </Td>
                      <Td align="right">{format.count(item.rowCount)}</Td>
                      <Td align="right">
                        {format.count(fileColumns(item.columns).length)}
                      </Td>
                      <Td>{format.dateTime(item.createdAt)}</Td>
                    </Tr>
                  ))
                )}
              </tbody>
            </Table>
          </TableScroll>
          {hasMore && (
            <div className="p-8">
              <LoadMore
                loading={list.loading}
                onClick={() => setPages(pages + 1)}
              />
            </div>
          )}
        </Pane>
      )}

      {selected
        ? !items.some((item) => item.id === selected) && detail
        : items.length > 0 && <Hint>{t("hint.pick_dataset")}</Hint>}
    </KnowledgePage>
  );
}
