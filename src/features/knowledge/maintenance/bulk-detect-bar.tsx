"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ConfirmAction,
  ErrorBlock,
  Fact,
  FactGrid,
  Field,
  Hint,
  NotAvailable,
  Pane,
  ProgressBeam,
  ResultReceipt,
  Spacer,
  Stack,
  Status,
  TextInput,
  TextLink,
} from "@/components/ui";
import { useResource } from "@/lib/use-resource";

import { isServiceMissing } from "../shared/source-failure";
import { useKnowledgeFormat } from "../shared/use-knowledge-format";
import {
  BULK,
  type BulkResult,
  COST_PER_CALL_USD,
  type Mode,
} from "./maintenance-types";

export type BulkDetectBarProps = {
  mode: Mode;
  /** A run finished: the lists have new entries. */
  onFinished: () => void;
};

/** Preview, run, receipt for the legacy stock of one tab. */
export function BulkDetectBar({ mode, onFinished }: BulkDetectBarProps) {
  const t = useTranslations("maintenance");
  const format = useKnowledgeFormat();
  const config = BULK[mode];
  const preview = useResource(() => config.preview(), [mode]);
  const [limitText, setLimitText] = useState(String(config.defaultLimit));
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<BulkResult | null>(null);
  const [error, setError] = useState<unknown>(undefined);

  const limit = Number(limitText);
  const validLimit =
    Number.isInteger(limit) && limit >= 1 && limit <= config.maxLimit;
  const data = preview.data;
  const missing =
    preview.error !== undefined && isServiceMissing(preview.error);
  const available = data?.detectorAvailable === true;
  const canStart =
    available && (data?.unchecked ?? 0) > 0 && validLimit && !running;
  const needsConfirm = limit > config.confirmAbove;
  const calls = limit * config.callsPerItem;

  const start = async () => {
    setRunning(true);
    setError(undefined);
    setResult(null);
    await config
      .run(limit)
      .then((res) => {
        setResult(res);
        onFinished();
        return res;
      })
      .catch((cause: unknown) => setError(cause));
    setRunning(false);
    void preview.reload();
  };

  const button = (onClick: () => void) => (
    <Button size={32} loading={running} disabled={!canStart} onClick={onClick}>
      {t("bulk.start")}
    </Button>
  );

  return (
    <>
      <div className="glass flex flex-wrap items-center gap-14 rounded-12 border border-line px-16 py-12">
        {data && !preview.error ? (
          <>
            {available ? (
              <Status tone="ok">{t("bulk.detector_ready")}</Status>
            ) : (
              <Status tone="warn">{t(`bulk.detector_missing_${mode}`)}</Status>
            )}
            <Hint>
              {t("bulk.summary", {
                unchecked: format.count(data.unchecked),
                checked: format.count(data.alreadyChecked),
                without: format.count(data.withoutEmbedding),
              })}
            </Hint>
          </>
        ) : missing ? (
          <Status tone="warn">{t("bulk.detector_unavailable")}</Status>
        ) : preview.error !== undefined ? (
          <>
            <NotAvailable />
            <TextLink icon="refresh" onClick={() => void preview.reload()}>
              {t("button.reload")}
            </TextLink>
          </>
        ) : (
          <Hint>{t("bulk.loading")}</Hint>
        )}
        <Spacer />
        <Field label="">
          <TextInput
            aria-label={t("bulk.limit_label")}
            inputMode="numeric"
            value={limitText}
            invalid={!validLimit}
            disabled={running}
            className="w-90"
            trailing={
              <span className="text-12 whitespace-nowrap text-meta">
                {t("bulk.limit")}
              </span>
            }
            onChange={(event) => setLimitText(event.target.value)}
          />
        </Field>
        {needsConfirm ? (
          <ConfirmAction
            level={1}
            confirmVariant="primary"
            title={t(`bulk.confirm_title_${mode}`, { count: limit })}
            confirmLabel={t("bulk.confirm_start")}
            onConfirm={start}
            trigger={({ start: open }) => button(open)}
          >
            <Stack>
              <FactGrid>
                <Fact label={t("bulk.fact_unchecked")}>
                  {format.count(data?.unchecked ?? 0)}
                </Fact>
                <Fact label={t("bulk.fact_limit")}>{format.count(limit)}</Fact>
                <Fact label={t("bulk.fact_calls")}>
                  {config.callsPerItem > 0
                    ? t("bulk.calls_up_to", { count: format.count(calls) })
                    : t("bulk.calls_none")}
                </Fact>
                <Fact label={t("bulk.fact_cost")}>
                  {config.callsPerItem > 0
                    ? t("bulk.cost_about", {
                        cost: format.decimal(calls * COST_PER_CALL_USD),
                      })
                    : t("bulk.cost_none")}
                </Fact>
              </FactGrid>
              <Hint>
                {t(
                  config.callsPerItem > 0
                    ? "bulk.cost_hint_llm"
                    : "bulk.cost_hint_embedding",
                  { threshold: config.confirmAbove },
                )}
              </Hint>
            </Stack>
          </ConfirmAction>
        ) : (
          button(() => void start())
        )}
      </div>
      {running && <ProgressBeam label={t("bulk.running")} />}
      {result && <BulkReceipt mode={mode} result={result} />}
      {error !== undefined && (
        <ErrorBlock
          error={error}
          title={t("bulk.failed")}
          what={
            isServiceMissing(error) ? t("bulk.detector_unavailable") : undefined
          }
          onRetry={() => void start()}
        />
      )}
    </>
  );
}

function BulkReceipt({ mode, result }: { mode: Mode; result: BulkResult }) {
  const t = useTranslations("maintenance");
  const format = useKnowledgeFormat();
  return (
    <Pane pad={16} gap={8}>
      <ResultReceipt
        label={t("bulk.receipt_label", {
          duration: format.seconds(result.durationMs),
        })}
        applied={t(`bulk.receipt_created_${mode}`, { count: result.created })}
        skipped={
          result.skippedNoEmbedding > 0
            ? t("bulk.receipt_skipped", { count: result.skippedNoEmbedding })
            : undefined
        }
        failed={
          result.failed > 0
            ? t("bulk.receipt_failed", { count: result.failed })
            : undefined
        }
        note={t("bulk.receipt_note", {
          scanned: format.count(result.scanned),
          checked: format.count(result.checked),
        })}
      />
    </Pane>
  );
}
