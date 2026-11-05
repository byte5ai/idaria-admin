"use client";

import { useTranslations } from "next-intl";

import { Card, Code, Hint, Pane, Row, Stack, TextLink } from "@/components/ui";
import {
  ApiError,
  type ExcerptMergeDetailDto,
  type ExcerptMergeResolution,
  getExcerptMergeDetail,
  type MemorableKnowledgeNode,
  resolveExcerptMergeCandidate,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { useKnowledgeFormat } from "../shared/use-knowledge-format";
import { type DetailProps, FailureOrMissing } from "./inconsistency-detail";
import {
  DetailSkeletonText,
  IssueStatusLabel,
  PairGrid,
  ResolvedFacts,
  ResolveForm,
} from "./issue-parts";

function ExcerptSide({
  letter,
  excerpt,
  parent,
}: {
  letter: "A" | "B";
  excerpt: ExcerptMergeDetailDto["excerptA"];
  parent: MemorableKnowledgeNode | null;
}) {
  const t = useTranslations("maintenance");
  if (!excerpt) {
    return (
      <Card className="shadow-lit">
        <span className="text-13 font-medium text-meta">{letter}</span>
        <Hint>{t("side.excerpt_not_accessible")}</Hint>
      </Card>
    );
  }
  return (
    <Card className="shadow-lit">
      <Row gap={10}>
        <span className="text-13 font-medium text-meta">{letter}</span>
        <Hint>
          {t("side.excerpt_meta", {
            position: excerpt.props.position + 1,
            source: excerpt.props.source,
          })}
        </Hint>
      </Row>
      <span className="text-16 leading-[1.5] text-ink">
        {t("side.quoted", { text: excerpt.props.text })}
      </span>
      {parent ? (
        <>
          <Hint>{t("side.parent", { summary: parent.props.summary })}</Hint>
          <TextLink
            href={`/knowledge/memories/${encodeURIComponent(parent.id)}`}
            icon="arrow-right"
            className="self-start"
          >
            {t("side.open_memory")}
          </TextLink>
        </>
      ) : (
        <Hint>{t("side.not_accessible")}</Hint>
      )}
    </Card>
  );
}

export function ExcerptDuplicateDetail({
  id,
  onResolved,
  onStale,
}: DetailProps) {
  const t = useTranslations("maintenance");
  const format = useKnowledgeFormat();
  const detail = useResource(() => getExcerptMergeDetail(id), [id]);
  const data = detail.data?.id === id ? detail.data : undefined;

  const describe = (error: ApiError) => {
    if (error.code === "duplicates.not_an_owner") {
      return t("error.not_an_owner");
    }
    if (error.code === "duplicates.excerpt_not_found") {
      return t("error.not_found");
    }
    return undefined;
  };

  return (
    <Pane pad={16} title={t("title.excerpt_duplicate")}>
      {detail.error !== undefined && !data ? (
        <FailureOrMissing
          error={detail.error}
          onRetry={() => void detail.reload()}
        />
      ) : !data ? (
        <DetailSkeletonText />
      ) : (
        <Stack>
          <Row>
            <IssueStatusLabel status={data.props.status} />
            <Hint>
              {t("duplicate.cosine_label")}{" "}
              <Code size={12} color="meta">
                {format.decimal(data.props.cosine_sim, 3)}
              </Code>
            </Hint>
          </Row>
          <PairGrid>
            <ExcerptSide letter="A" excerpt={data.excerptA} parent={data.mkA} />
            <ExcerptSide letter="B" excerpt={data.excerptB} parent={data.mkB} />
          </PairGrid>
          {data.props.status === "open" ? (
            <ResolveForm<ExcerptMergeResolution>
              key={data.id}
              options={[
                {
                  value: "keep_a",
                  label: t("resolve.keep_a"),
                  description: t("resolve.keep_a_excerpt_hint"),
                  deletes: data.excerptB?.props.text ?? null,
                  submitLabel: t("resolve.delete_b"),
                },
                {
                  value: "keep_b",
                  label: t("resolve.keep_b"),
                  description: t("resolve.keep_b_excerpt_hint"),
                  deletes: data.excerptA?.props.text ?? null,
                  submitLabel: t("resolve.delete_a"),
                },
                {
                  value: "not_duplicate",
                  label: t("resolve.not_duplicate"),
                  description: t("resolve.not_duplicate_hint"),
                  submitLabel: t("resolve.submit_not_duplicate"),
                },
              ]}
              onResolve={(resolution, reason) =>
                resolveExcerptMergeCandidate(id, {
                  resolution,
                  ...(reason ? { reason } : {}),
                })
              }
              onResolved={onResolved}
              onStale={onStale}
              describe={describe}
              quoteHint={t("resolve.quote_hint_excerpt")}
              confirmDeleteTitle={t("confirm.delete_excerpt_title")}
              confirmResolveTitle={(label) =>
                t("confirm.resolve_title", { label: String(label) })
              }
            />
          ) : (
            <ResolvedFacts
              status={data.props.status}
              resolution={
                data.props.resolution
                  ? t(`resolve.${data.props.resolution}`)
                  : null
              }
              resolvedAt={data.props.resolved_at}
              resolvedBy={data.props.resolved_by}
            />
          )}
        </Stack>
      )}
    </Pane>
  );
}
