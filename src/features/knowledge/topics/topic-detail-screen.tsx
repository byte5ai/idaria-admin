"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import {
  Code,
  EmptyState,
  ErrorBlock,
  Fact,
  FactGrid,
  Pane,
  Skeleton,
  Stack,
  Status,
  Table,
  TableScroll,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { ApiError, getTopicDetail } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { clip } from "../shared/memory-quote";
import { KnowledgePage, useKnowledgeCrumbs } from "../shared/page-shell";
import { SourceFailure } from "../shared/source-failure";
import { useKnowledgeFormat } from "../shared/use-knowledge-format";

export function TopicDetailScreen({ id }: { id: string }) {
  const t = useTranslations("topics");
  const tk = useTranslations("knowledge");
  const crumbs = useKnowledgeCrumbs();
  const format = useKnowledgeFormat();
  const router = useRouter();
  const topic = useResource(() => getTopicDetail(id), [id]);
  const list = { label: t("title.list"), href: "/knowledge/topics" };
  const data = topic.data;

  if (topic.error !== undefined && !data) {
    const missing =
      topic.error instanceof ApiError && topic.error.status === 404;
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
            error={topic.error}
            title={t("title.detail")}
            onRetry={() => void topic.reload()}
          />
        )}
      </KnowledgePage>
    );
  }

  return (
    <KnowledgePage
      breadcrumbs={[
        crumbs.root,
        list,
        { label: data?.props.name ?? t("title.detail") },
      ]}
      title={data?.props.name ?? t("title.detail")}
      description={data?.props.description}
    >
      {!data ? (
        <Pane title={t("title.facts")}>
          <Stack>
            <Skeleton height={20} width="60%" />
            <Skeleton height={14} width="40%" />
          </Stack>
        </Pane>
      ) : (
        <>
          <Pane title={t("title.facts")}>
            <FactGrid columns={3}>
              <Fact label={t("column.members")}>
                {format.count(data.props.member_count)}
              </Fact>
              <Fact label={t("column.created")}>
                {format.dateTime(data.props.created_at)}
              </Fact>
              <Fact label={t("column.naming")}>
                {data.props.naming_source === "fallback" ? (
                  <Status tone="warn">{t("naming.fallback")}</Status>
                ) : (
                  t("naming.llm")
                )}
              </Fact>
            </FactGrid>
          </Pane>
          {data.members.length === 0 ? (
            <EmptyState
              title={t("title.members")}
              message={t("empty.no_members")}
            />
          ) : (
            <Pane flush title={t("title.members")}>
              <TableScroll>
                <Table className="min-w-640">
                  <thead>
                    <tr>
                      <Th className="w-120">{t("column.kind")}</Th>
                      <Th>{t("column.summary")}</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.members.map((member) => (
                      <Tr
                        key={member.id}
                        onClick={() =>
                          router.push(
                            `/knowledge/memories/${encodeURIComponent(member.id)}`,
                          )
                        }
                      >
                        <Td>
                          <Code size={12} color="text">
                            {tk.has(`kind.${member.props.kind}`)
                              ? tk(`kind.${member.props.kind}`)
                              : member.props.kind}
                          </Code>
                        </Td>
                        <Td strong>{clip(member.props.summary, 140)}</Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </TableScroll>
            </Pane>
          )}
        </>
      )}
    </KnowledgePage>
  );
}
