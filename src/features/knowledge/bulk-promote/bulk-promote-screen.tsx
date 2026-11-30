"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  BeamSlider,
  Button,
  ConfirmAction,
  ErrorBlock,
  Fact,
  FactGrid,
  Field,
  Hint,
  Metric,
  NotAvailable,
  Pane,
  ProgressBeam,
  ResultReceipt,
  Row,
  Stack,
  Status,
  TextInput,
} from "@/components/ui";
import {
  type BulkPromoteRunResult,
  previewBulkPromote,
  runBulkPromote,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { KnowledgePage, useKnowledgeCrumbs } from "../shared/page-shell";
import { isServiceMissing, SourceFailure } from "../shared/source-failure";
import { useKnowledgeFormat } from "../shared/use-knowledge-format";
import { RetiredTurnsPane } from "./retired-turns-pane";

const CONFIRM_ABOVE = 50;
const COST_PER_SCORE_USD = 0.02;
const LIMIT_MIN = 1;
const LIMIT_MAX = 1000;
const DEFAULT_LIMIT = "100";

function parseLimit(text: string): number | null {
  const value = Number(text);
  return Number.isInteger(value) && value >= LIMIT_MIN && value <= LIMIT_MAX
    ? value
    : null;
}

export function BulkPromoteScreen() {
  const t = useTranslations("bulk_promote");
  const crumbs = useKnowledgeCrumbs();
  const format = useKnowledgeFormat();
  const [threshold, setThreshold] = useState(0.7);
  const [scoreText, setScoreText] = useState(DEFAULT_LIMIT);
  const [promoteText, setPromoteText] = useState(DEFAULT_LIMIT);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<BulkPromoteRunResult | null>(null);
  const [error, setError] = useState<unknown>(undefined);

  const preview = useResource(() => previewBulkPromote(threshold), [threshold]);
  const data = preview.error === undefined ? preview.data : undefined;
  const scoreLimit = parseLimit(scoreText);
  const promoteLimit = parseLimit(promoteText);
  const canRun =
    data?.scorerAvailable === true &&
    scoreLimit !== null &&
    promoteLimit !== null &&
    !running;
  const needsConfirm = (scoreLimit ?? 0) > CONFIRM_ABOVE;

  const run = async () => {
    if (scoreLimit === null || promoteLimit === null) return;
    setRunning(true);
    setError(undefined);
    setResult(null);
    await runBulkPromote({ scoreLimit, promoteLimit, threshold })
      .then((res) => {
        setResult(res);
        return res;
      })
      .catch((cause: unknown) => setError(cause));
    setRunning(false);
    void preview.reload();
  };

  const startButton = (onClick: () => void) => (
    <Button
      variant="primary"
      loading={running}
      disabled={!canRun}
      onClick={onClick}
    >
      {t("button.start")}
    </Button>
  );

  return (
    <KnowledgePage
      breadcrumbs={[crumbs.root, { label: t("title.page") }]}
      title={t("title.page")}
      description={t("description.page")}
      actions={
        <Button
          size={32}
          icon="refresh"
          loading={preview.loading}
          disabled={running}
          onClick={() => void preview.reload()}
        >
          {t("button.refresh_preview")}
        </Button>
      }
    >
      {preview.error !== undefined ? (
        <SourceFailure
          error={preview.error}
          title={t("title.preview")}
          unavailable={t("error.unavailable")}
          onRetry={() => void preview.reload()}
        />
      ) : (
        <Pane
          pad={16}
          title={t("title.preview")}
          description={t("preview.free")}
        >
          <FactGrid columns={4}>
            <Fact label={t("preview.unscored")}>
              {data ? (
                <Metric size={24}>
                  {format.count(data.nullSignificanceCount)}
                </Metric>
              ) : (
                <NotAvailable label={t("preview.loading")} />
              )}
            </Fact>
            <Fact
              label={t("preview.eligible", {
                threshold: format.decimal(threshold),
              })}
            >
              {data ? (
                <Metric size={24}>
                  {format.count(data.eligibleForPromoteCount)}
                </Metric>
              ) : (
                <NotAvailable label={t("preview.loading")} />
              )}
            </Fact>
            <Fact label={t("preview.promoted")}>
              {data ? (
                <Metric size={24}>
                  {format.count(data.alreadyPromotedCount)}
                </Metric>
              ) : (
                <NotAvailable label={t("preview.loading")} />
              )}
            </Fact>
            <Fact label={t("preview.scorer")}>
              {!data ? (
                <NotAvailable label={t("preview.loading")} />
              ) : data.scorerAvailable ? (
                <Status tone="ok">{t("preview.scorer_ready")}</Status>
              ) : (
                <Status tone="warn">{t("preview.scorer_missing")}</Status>
              )}
            </Fact>
          </FactGrid>
        </Pane>
      )}

      <Pane title={t("title.parameters")}>
        <Stack gap={16}>
          <Field
            label={t("field.threshold")}
            aside={<Hint>{format.decimal(threshold)}</Hint>}
          >
            <BeamSlider
              label={t("field.threshold")}
              value={threshold}
              min={0}
              max={1}
              step={0.05}
              disabled={running}
              valueText={format.decimal(threshold)}
              onChange={(value) => setThreshold(Math.round(value * 20) / 20)}
            />
          </Field>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-20">
            <Field
              label={t("field.score_limit")}
              hint={t("field.limit_hint")}
              error={scoreLimit === null ? t("error.limit") : undefined}
            >
              <TextInput
                inputMode="numeric"
                value={scoreText}
                disabled={running}
                onChange={(event) => setScoreText(event.target.value)}
              />
            </Field>
            <Field
              label={t("field.promote_limit")}
              hint={t("field.limit_hint")}
              error={promoteLimit === null ? t("error.limit") : undefined}
            >
              <TextInput
                inputMode="numeric"
                value={promoteText}
                disabled={running}
                onChange={(event) => setPromoteText(event.target.value)}
              />
            </Field>
          </div>
          <Row>
            {needsConfirm ? (
              <ConfirmAction
                level={1}
                confirmVariant="primary"
                title={t("confirm.title", { count: scoreLimit ?? 0 })}
                confirmLabel={t("confirm.start")}
                onConfirm={run}
                trigger={({ start }) => startButton(start)}
              >
                <Stack>
                  <FactGrid>
                    <Fact label={t("preview.unscored")}>
                      {format.count(data?.nullSignificanceCount ?? 0)}
                    </Fact>
                    <Fact label={t("confirm.limit")}>
                      {format.count(scoreLimit ?? 0)}
                    </Fact>
                    <Fact label={t("confirm.calls")}>
                      {t("confirm.calls_up_to", {
                        count: format.count(scoreLimit ?? 0),
                      })}
                    </Fact>
                    <Fact label={t("confirm.cost")}>
                      {t("confirm.cost_about", {
                        cost: format.decimal(
                          (scoreLimit ?? 0) * COST_PER_SCORE_USD,
                        ),
                      })}
                    </Fact>
                  </FactGrid>
                  <Hint>{t("confirm.hint", { threshold: CONFIRM_ABOVE })}</Hint>
                </Stack>
              </ConfirmAction>
            ) : (
              startButton(() => void run())
            )}
            {data && !data.scorerAvailable && (
              <Hint>{t("hint.no_scorer")}</Hint>
            )}
            {data?.scorerAvailable && <Hint>{t("hint.idempotent")}</Hint>}
          </Row>
          {running && <ProgressBeam label={t("hint.running")} />}
        </Stack>
      </Pane>

      {result && <PromoteReceipt result={result} />}
      {error !== undefined && (
        <ErrorBlock
          error={error}
          title={t("error.failed")}
          what={isServiceMissing(error) ? t("hint.no_scorer") : undefined}
          onRetry={() => void run()}
        />
      )}
      <RetiredTurnsPane />
    </KnowledgePage>
  );
}

function PromoteReceipt({ result }: { result: BulkPromoteRunResult }) {
  const t = useTranslations("bulk_promote");
  const format = useKnowledgeFormat();
  const { scorePhase: score, promotePhase: promote } = result;
  const failed = score.failed + promote.failed;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-20">
      <Pane pad={16} gap={8} title={t("receipt.score_title")}>
        <ResultReceipt
          label={t("receipt.duration", {
            duration: format.seconds(result.durationMs),
          })}
          applied={t("receipt.scored", { count: score.scored })}
          skipped={t("receipt.scanned", { count: score.scanned })}
          failed={
            score.failed > 0
              ? t("receipt.failed", { count: score.failed })
              : undefined
          }
        />
      </Pane>
      <Pane pad={16} gap={8} title={t("receipt.promote_title")}>
        <ResultReceipt
          applied={t("receipt.promoted", { count: promote.promoted })}
          skipped={t("receipt.skipped", {
            already: format.count(promote.alreadyPromoted),
            below: format.count(promote.belowThreshold),
            scanned: format.count(promote.scanned),
          })}
          failed={
            promote.failed > 0
              ? t("receipt.failed", { count: promote.failed })
              : undefined
          }
          note={
            [
              (promote.skipped ?? 0) > 0
                ? t("receipt.left_out", { count: promote.skipped ?? 0 })
                : null,
              failed > 0 ? t("receipt.rerun") : null,
            ]
              .filter(Boolean)
              .join(" ") || undefined
          }
        />
      </Pane>
    </div>
  );
}
