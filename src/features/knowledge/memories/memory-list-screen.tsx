"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  EmptyState,
  ErrorBlock,
  LoadMore,
  Pane,
  Row,
  Segmented,
  Table,
  TableScroll,
  TableSkeletonRows,
  Td,
  TextLink,
  Th,
  Tr,
} from "@/components/ui";
import {
  listMemories,
  type MemorableKind,
  type MemorableKnowledgeNode,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { clip } from "../shared/memory-quote";
import { KnowledgePage, useKnowledgeCrumbs } from "../shared/page-shell";
import { SourceFailure } from "../shared/source-failure";
import { useKnowledgeFormat } from "../shared/use-knowledge-format";
import { MEMORY_KINDS } from "./memory-kinds";
import { mergePage } from "./merge-pages";

const PAGE_LIMIT = 100;

type KindFilter = MemorableKind | "all";

export function MemoryListScreen() {
  const t = useTranslations("memories");
  const tk = useTranslations("knowledge");
  const crumbs = useKnowledgeCrumbs();
  const format = useKnowledgeFormat();
  const router = useRouter();
  const [filter, setFilter] = useState<KindFilter>("all");

  const memories = useResource(
    () =>
      listMemories({
        limit: PAGE_LIMIT,
        ...(filter === "all" ? {} : { kind: filter }),
      }),
    [filter],
  );
  // Pages after the first. They belong to one first page: a reload or a new
  // filter produces a new `memories.data` object and drops them.
  const [more, setMore] = useState<{
    base: unknown;
    items: MemorableKnowledgeNode[];
    cursor: string | null;
  } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<unknown>(undefined);
  const extra = more?.base === memories.data ? more : null;
  const items = mergePage(memories.data?.items ?? [], extra?.items ?? []);
  const cursor = extra ? extra.cursor : (memories.data?.nextCursor ?? null);

  const loadMore = async () => {
    if (cursor === null) return;
    setLoadingMore(true);
    setMoreError(undefined);
    await listMemories({
      limit: PAGE_LIMIT,
      cursor,
      ...(filter === "all" ? {} : { kind: filter }),
    })
      .then((page) => {
        setMore({
          base: memories.data,
          items: mergePage(extra?.items ?? [], page.items),
          cursor: page.nextCursor ?? null,
        });
        return page;
      })
      .catch((cause: unknown) => setMoreError(cause));
    setLoadingMore(false);
  };

  const options = [
    { value: "all" as const, label: t("filter.all") },
    ...MEMORY_KINDS.map((kind) => ({ value: kind, label: tk(`kind.${kind}`) })),
  ];

  return (
    <KnowledgePage
      breadcrumbs={[crumbs.root, { label: t("title.list") }]}
      title={t("title.list")}
      description={t("description.list")}
      actions={
        <Button
          size={32}
          icon="refresh"
          loading={memories.loading}
          onClick={() => void memories.reload()}
        >
          {t("button.reload")}
        </Button>
      }
    >
      <Row>
        <Segmented
          aria-label={t("filter.label")}
          options={options}
          value={filter}
          onChange={setFilter}
        />
      </Row>

      {memories.error !== undefined ? (
        <SourceFailure
          error={memories.error}
          title={t("title.list")}
          onRetry={() => void memories.reload()}
        />
      ) : !memories.loading && items.length === 0 ? (
        <EmptyState
          message={filter === "all" ? t("empty.none") : t("empty.none_of_kind")}
          hint={t("empty.hint")}
          action={
            <TextLink
              href="/workbench/chat"
              icon="arrow-right"
              className="self-start"
            >
              {t("empty.open_chat")}
            </TextLink>
          }
        />
      ) : (
        <Pane flush>
          <TableScroll>
            <Table rowHeight={52} className="min-w-860">
              <thead>
                <tr>
                  <Th>{t("column.summary")}</Th>
                  <Th className="w-120">{t("column.kind")}</Th>
                  <Th className="w-100" align="right">
                    {t("column.significance")}
                  </Th>
                  <Th className="w-100" align="right">
                    {t("column.owners")}
                  </Th>
                  <Th className="w-160">{t("column.created")}</Th>
                </tr>
              </thead>
              <tbody>
                {memories.loading && items.length === 0 ? (
                  <TableSkeletonRows columns={5} />
                ) : (
                  items.map((item) => (
                    <Tr
                      key={item.id}
                      onClick={() =>
                        router.push(
                          `/knowledge/memories/${encodeURIComponent(item.id)}`,
                        )
                      }
                    >
                      <Td strong>{clip(item.props.summary, 120)}</Td>
                      <Td>
                        <Code size={12} color="text">
                          {tk.has(`kind.${item.props.kind}`)
                            ? tk(`kind.${item.props.kind}`)
                            : item.props.kind}
                        </Code>
                      </Td>
                      <Td align="right">
                        {item.props.significance === undefined
                          ? "–"
                          : format.decimal(item.props.significance)}
                      </Td>
                      <Td align="right">
                        {format.count(item.props.acl_owners.length)}
                      </Td>
                      <Td>{format.dateTime(item.props.created_at)}</Td>
                    </Tr>
                  ))
                )}
              </tbody>
            </Table>
          </TableScroll>
        </Pane>
      )}
      {moreError !== undefined && (
        <ErrorBlock error={moreError} onRetry={() => void loadMore()} />
      )}
      {cursor !== null && (
        <LoadMore loading={loadingMore} onClick={() => void loadMore()} />
      )}
    </KnowledgePage>
  );
}
