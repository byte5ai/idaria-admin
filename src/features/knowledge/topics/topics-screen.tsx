"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  BeamSlider,
  Button,
  ConfirmAction,
  EmptyState,
  ErrorBlock,
  Fact,
  FactGrid,
  Field,
  Hint,
  Pane,
  ProgressBeam,
  Prose,
  ResultReceipt,
  Row,
  Stack,
  Status,
  Table,
  TableScroll,
  TableSkeletonRows,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import {
  listTopics,
  reclusterTopics,
  type TopicReclusterResultDto,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { clip } from "../shared/memory-quote";
import { KnowledgePage, useKnowledgeCrumbs } from "../shared/page-shell";
import { SourceFailure } from "../shared/source-failure";
import { useKnowledgeFormat } from "../shared/use-knowledge-format";

const CONFIRM_ABOVE = 30;

export function TopicsScreen() {
  const t = useTranslations("topics");
  const crumbs = useKnowledgeCrumbs();
  const format = useKnowledgeFormat();
  const router = useRouter();
  const topics = useResource(() => listTopics(), []);
  const [similarity, setSimilarity] = useState(0.6);
  const [minSize, setMinSize] = useState(3);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<TopicReclusterResultDto | null>(null);
  const [error, setError] = useState<unknown>(undefined);

  const items = [...(topics.data?.items ?? [])].sort(
    (a, b) => b.props.member_count - a.props.member_count,
  );
  const existing = items.length;

  const recluster = async () => {
    setRunning(true);
    setError(undefined);
    setResult(null);
    await reclusterTopics({
      similarityThreshold: similarity,
      minClusterSize: minSize,
    })
      .then((res) => {
        setResult(res);
        return res;
      })
      .catch((cause: unknown) => setError(cause));
    setRunning(false);
    void topics.reload();
  };

  const trigger = (onClick: () => void) => (
    <Button
      variant="danger"
      size={32}
      loading={running}
      disabled={topics.loading}
      onClick={onClick}
    >
      {t("recluster.start")}
    </Button>
  );

  return (
    <KnowledgePage
      breadcrumbs={[crumbs.root, { label: t("title.list") }]}
      title={t("title.list")}
      description={t("description.list")}
      actions={
        <Button
          size={32}
          icon="refresh"
          loading={topics.loading}
          onClick={() => void topics.reload()}
        >
          {t("button.reload")}
        </Button>
      }
    >
      <Pane
        pad={16}
        title={t("recluster.title")}
        description={t("recluster.description")}
      >
        <Stack>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-20">
            <Field
              label={t("recluster.similarity")}
              aside={<Hint>{format.decimal(similarity)}</Hint>}
            >
              <BeamSlider
                label={t("recluster.similarity")}
                value={similarity}
                min={0.3}
                max={0.95}
                step={0.05}
                disabled={running}
                valueText={format.decimal(similarity)}
                onChange={(value) => setSimilarity(Math.round(value * 20) / 20)}
              />
            </Field>
            <Field
              label={t("recluster.min_size")}
              aside={<Hint>{format.count(minSize)}</Hint>}
            >
              <BeamSlider
                label={t("recluster.min_size")}
                value={minSize}
                min={2}
                max={20}
                step={1}
                disabled={running}
                valueText={format.count(minSize)}
                onChange={setMinSize}
              />
            </Field>
          </div>
          <Row>
            {existing > CONFIRM_ABOVE ? (
              <ConfirmAction
                level={1}
                tone="warn"
                title={t("recluster.confirm_title", { count: existing })}
                confirmLabel={t("recluster.confirm_start")}
                onConfirm={recluster}
                trigger={({ start }) => trigger(start)}
              >
                <Prose>{t("recluster.confirm_body")}</Prose>
              </ConfirmAction>
            ) : (
              trigger(() => void recluster())
            )}
            <Hint>{t("recluster.hint")}</Hint>
          </Row>
          {running && <ProgressBeam label={t("recluster.running")} />}
        </Stack>
      </Pane>

      {result && <ReclusterReceipt result={result} />}
      {error !== undefined && (
        <ErrorBlock
          error={error}
          title={t("recluster.failed")}
          onRetry={() => void recluster()}
        />
      )}

      {topics.error !== undefined ? (
        <SourceFailure
          error={topics.error}
          title={t("title.list")}
          unavailable={t("error.unavailable")}
          onRetry={() => void topics.reload()}
        />
      ) : !topics.loading && existing === 0 ? (
        <EmptyState message={t("empty.none")} hint={t("empty.hint")} />
      ) : (
        <Pane flush>
          <TableScroll>
            <Table rowHeight={52} className="min-w-860">
              <thead>
                <tr>
                  <Th className="w-260">{t("column.name")}</Th>
                  <Th>{t("column.description")}</Th>
                  <Th className="w-100" align="right">
                    {t("column.members")}
                  </Th>
                  <Th className="w-130">{t("column.created")}</Th>
                </tr>
              </thead>
              <tbody>
                {topics.loading && existing === 0 ? (
                  <TableSkeletonRows columns={4} />
                ) : (
                  items.map((item) => (
                    <Tr
                      key={item.id}
                      onClick={() =>
                        router.push(
                          `/knowledge/topics/${encodeURIComponent(item.id)}`,
                        )
                      }
                    >
                      <Td strong>
                        <span className="flex flex-col gap-2">
                          {item.props.name}
                          {item.props.naming_source === "fallback" && (
                            <Status tone="warn" size={12}>
                              {t("naming.fallback")}
                            </Status>
                          )}
                        </span>
                      </Td>
                      <Td>{clip(item.props.description, 120)}</Td>
                      <Td align="right">
                        {format.count(item.props.member_count)}
                      </Td>
                      <Td>{format.shortDate(item.props.created_at)}</Td>
                    </Tr>
                  ))
                )}
              </tbody>
            </Table>
          </TableScroll>
        </Pane>
      )}
    </KnowledgePage>
  );
}

function ReclusterReceipt({ result }: { result: TopicReclusterResultDto }) {
  const t = useTranslations("topics");
  const format = useKnowledgeFormat();
  return (
    <Pane pad={16} gap={12}>
      <ResultReceipt
        label={t("receipt.label", {
          duration: format.seconds(result.durationMs),
        })}
        applied={t("receipt.created", { count: result.topicsCreated })}
        skipped={t("receipt.deleted", { count: result.topicsDeleted })}
      />
      <FactGrid columns={4}>
        <Fact label={t("receipt.scanned")}>
          {format.count(result.totalMemoriesScanned)}
        </Fact>
        <Fact label={t("receipt.with_embedding")}>
          {format.count(result.memoriesWithEmbedding)}
        </Fact>
        <Fact label={t("receipt.unclustered")}>
          {format.count(result.unclusteredMemories)}
        </Fact>
        <Fact label={t("receipt.llm_calls")}>
          {format.count(result.haikuCalls)}
        </Fact>
      </FactGrid>
    </Pane>
  );
}
