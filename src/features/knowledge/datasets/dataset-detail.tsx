"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  ConfirmAction,
  EmptyState,
  ErrorBlock,
  Hint,
  LoadMore,
  Pane,
  Prose,
  Row,
  Stack,
  Table,
  TableScroll,
  TableSkeletonRows,
  Td,
  Th,
} from "@/components/ui";
import {
  ApiError,
  deleteDataset,
  getDataset,
  getDatasetRows,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { Quote } from "../shared/memory-quote";
import { SourceFailure } from "../shared/source-failure";
import { useKnowledgeFormat } from "../shared/use-knowledge-format";
import { fileColumns, renderCell, ROW_PAGE } from "./dataset-helpers";

export type DatasetDetailProps = {
  id: string;
  onClose: () => void;
  onDeleted: (name: string) => void;
  /** It is gone: deleted in another window. */
  onMissing: () => void;
};

export function DatasetDetail({
  id,
  onClose,
  onDeleted,
  onMissing,
}: DatasetDetailProps) {
  const t = useTranslations("datasets");
  const format = useKnowledgeFormat();
  const [pages, setPages] = useState(1);
  const dataset = useResource(() => getDataset(id), [id]);
  const rows = useResource(async () => {
    const results = await Promise.all(
      Array.from({ length: pages }, (_, page) =>
        getDatasetRows(id, { limit: ROW_PAGE, offset: page * ROW_PAGE }),
      ),
    );
    return {
      rows: results.flatMap((result) => result.rows ?? []),
      total: results[0]?.totalMatched ?? 0,
    };
  }, [id, pages]);

  const missing =
    dataset.error instanceof ApiError && dataset.error.status === 404;

  if (missing) {
    return (
      <ErrorBlock
        title={t("title.detail")}
        what={t("error.gone")}
        todo={t("error.gone_todo")}
        action={{ label: t("button.close"), onClick: onMissing }}
      />
    );
  }
  if (dataset.error !== undefined) {
    return (
      <SourceFailure
        error={dataset.error}
        title={t("title.detail")}
        onRetry={() => void dataset.reload()}
      />
    );
  }

  const data = dataset.data;
  const columns = fileColumns(data?.columns ?? []);
  const loadedRows = rows.data?.rows ?? [];
  const firstRow = loadedRows[0];
  const total = rows.data?.total ?? 0;

  return (
    <>
      <Pane
        flush
        title={data?.name ?? t("title.detail")}
        description={
          data ? (
            <Code size={12} color="meta">
              {data.sourceFileName}
            </Code>
          ) : undefined
        }
        actions={
          <Row gap={8}>
            {data && (
              <ConfirmAction
                level={1}
                tone="down"
                title={t("confirm.delete_title")}
                confirmLabel={t("confirm.delete_confirm")}
                onConfirm={() =>
                  deleteDataset(id).then(() => onDeleted(data.name))
                }
                trigger={({ start }) => (
                  <Button size={32} variant="danger" onClick={start}>
                    {t("button.delete")}
                  </Button>
                )}
              >
                <Stack>
                  <Quote>{data.name}</Quote>
                  <Prose>
                    {t("confirm.delete_body", {
                      rows: format.count(data.rowCount),
                    })}
                  </Prose>
                </Stack>
              </ConfirmAction>
            )}
            <Button size={32} variant="ghost" onClick={onClose}>
              {t("button.close")}
            </Button>
          </Row>
        }
      >
        <TableScroll>
          <Table>
            <thead>
              <tr>
                <Th className="w-260">{t("schema.column")}</Th>
                <Th className="w-120">{t("schema.type")}</Th>
                <Th>{t("schema.sample")}</Th>
              </tr>
            </thead>
            <tbody>
              {!data ? (
                <TableSkeletonRows columns={3} rows={3} />
              ) : (
                columns.map((column) => (
                  <tr key={column.name}>
                    <Td strong>{column.name}</Td>
                    <Td>
                      <Code size={12} color="text">
                        {column.type}
                      </Code>
                    </Td>
                    <Td>
                      {renderCell(
                        firstRow ? firstRow[column.name] : column.sample,
                      )}
                    </Td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        </TableScroll>
      </Pane>
      <Hint>{t("schema.pseudonym_hint")}</Hint>

      {rows.error !== undefined ? (
        <SourceFailure
          error={rows.error}
          title={t("title.rows")}
          onRetry={() => void rows.reload()}
        />
      ) : !rows.loading && loadedRows.length === 0 ? (
        <EmptyState title={t("title.rows")} message={t("empty.no_rows")} />
      ) : (
        <Pane
          flush
          title={t("title.rows")}
          description={
            total > 0
              ? t("range", {
                  from: format.count(1),
                  to: format.count(loadedRows.length),
                  total: format.count(total),
                })
              : undefined
          }
        >
          <TableScroll>
            <Table>
              <thead>
                <tr>
                  {columns.map((column) => (
                    <Th key={column.name}>{column.name}</Th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.loading && loadedRows.length === 0 ? (
                  <TableSkeletonRows
                    columns={Math.max(columns.length, 1)}
                    rows={3}
                  />
                ) : (
                  loadedRows.map((row, index) => (
                    <tr key={index}>
                      {columns.map((column) => (
                        <Td key={column.name}>
                          {renderCell(row[column.name])}
                        </Td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </Table>
          </TableScroll>
          {loadedRows.length < total && (
            <div className="p-8">
              <LoadMore
                loading={rows.loading}
                onClick={() => setPages(pages + 1)}
              />
            </div>
          )}
        </Pane>
      )}
    </>
  );
}
