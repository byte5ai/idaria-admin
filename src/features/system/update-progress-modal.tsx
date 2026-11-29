"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";

import {
  Button,
  formatClock,
  Hint,
  InlineNotice,
  Modal,
  Pre,
  Stack,
  type StepItem,
  TextLink,
  useNow,
  VerticalSteps,
} from "@/components/ui";
import type { UpdateStatus } from "@/lib/core/api";

import {
  decodeFailure,
  describesThisRun,
  type InflightUpdate,
  type Outcome,
  stepStates,
  UPDATE_STEPS,
} from "./update-failure";

const DOCS_URL =
  "https://github.com/byte5ai/idaria/blob/main/docs/upgrading.md";
/** Health gate is 5 min; 12 min covers pull, gate and rollback. */
const STALL_AFTER_MS = 12 * 60_000;

export type PollingInfo = {
  intervalMs: number;
  lastAttemptAt: number | null;
  lastOkAt: number | null;
  attempts: number;
};

function FailureExplanation({
  status,
  inflight,
  outcome,
}: {
  status: UpdateStatus["executor"] | undefined;
  inflight: InflightUpdate;
  outcome: Outcome;
}) {
  const t = useTranslations("system_update");
  const decoded = decodeFailure(status?.failure, status?.error);
  const previous = inflight.previous ?? "?";
  const lead =
    outcome === "rolled_back"
      ? t("failure.rolled_back_body", { version: previous })
      : t("failure.not_rolled_back_body");

  return (
    <InlineNotice
      tone="down"
      title={
        decoded.kind === "never_reachable"
          ? t("failure.never_reachable_title")
          : decoded.kind === "version_never_matched"
            ? t("failure.version_title", { observed: decoded.observedVersion })
            : decoded.kind === "replace"
              ? t("failure.replace_title", { service: decoded.service ?? "?" })
              : t("failure.unknown_title")
      }
    >
      <span className="flex flex-col gap-6">
        <span>{lead}</span>
        {decoded.kind === "never_reachable" && (
          <>
            <span>{t("failure.never_reachable_body")}</span>
            <span>{t("failure.cause_secret")}</span>
            <span>{t("failure.cause_migration")}</span>
            <span>{t("failure.cause_logs")}</span>
          </>
        )}
        {decoded.kind === "version_never_matched" && (
          <span>{t("failure.version_body")}</span>
        )}
        {decoded.kind === "replace" && <span>{t("failure.replace_body")}</span>}
        {decoded.kind === "unknown" && decoded.message.length > 0 && (
          <Pre>{decoded.message}</Pre>
        )}
        <TextLink
          href={DOCS_URL}
          external
          icon="external"
          className="self-start"
        >
          {t("failure.docs")}
        </TextLink>
      </span>
    </InlineNotice>
  );
}

/** Blocks the page until the job ends. Only a stalled run may be dismissed. */
export function UpdateProgressModal({
  inflight,
  status,
  outcome,
  polling,
  onClose,
  onReload,
}: {
  inflight: InflightUpdate;
  status: UpdateStatus | null;
  outcome: Outcome;
  polling: PollingInfo;
  onClose: () => void;
  onReload: () => void;
}) {
  const t = useTranslations("system_update");
  const now = useNow(1000);

  const terminal = outcome !== "running";
  const mine = describesThisRun(status?.executor, inflight);
  const executor = mine ? status?.executor : undefined;
  const sidecarStart =
    typeof executor?.startedAt === "string"
      ? Date.parse(executor.startedAt)
      : Number.NaN;
  const startedAt = Number.isNaN(sidecarStart)
    ? inflight.startedAt
    : sidecarStart;
  const elapsed = now === null ? 0 : Math.max(0, now - startedAt);
  const stalled = !terminal && elapsed > STALL_AFTER_MS;

  const phase = executor?.phase ?? null;
  const failure = terminal ? (executor?.failure ?? null) : null;
  const states = stepStates(phase, failure, terminal, outcome === "failed");
  const rollingBack = phase === "rollback" && !terminal;
  const restarting =
    (phase === "replace" || phase === "health_gate") && !terminal;

  const reachable =
    polling.lastOkAt !== null &&
    (polling.lastAttemptAt === null ||
      polling.lastOkAt >= polling.lastAttemptAt);
  const sinceOk =
    polling.lastOkAt === null || now === null
      ? null
      : Math.max(0, now - polling.lastOkAt);

  const steps: StepItem[] = UPDATE_STEPS.map((step) => ({
    label: t(`step.${step}`),
    state: states[step],
    meta:
      states[step] === "current" || states[step] === "done"
        ? t.has(`step.${step}_${states[step]}`)
          ? t(`step.${step}_${states[step]}`)
          : undefined
        : undefined,
  }));
  if (rollingBack || outcome === "rolled_back") {
    steps.push({
      label: t("step.rollback", { version: inflight.previous ?? "?" }),
      state: outcome === "rolled_back" ? "done" : "current",
    });
  } else {
    steps.push({
      label: t("step.done"),
      state: outcome === "succeeded" ? "done" : "pending",
    });
  }

  const title =
    outcome === "succeeded"
      ? t("progress.title_succeeded", { version: inflight.target })
      : outcome === "rolled_back"
        ? t("progress.title_rolled_back", { version: inflight.target })
        : outcome === "failed"
          ? t("progress.title_failed", { version: inflight.target })
          : rollingBack
            ? t("progress.title_rolling_back", { version: inflight.target })
            : t("progress.title_running");

  // Escape only closes once the job ended.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && terminal) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [terminal, onClose]);

  const log = executor?.steps ?? [];

  return (
    <Modal
      open
      width={520}
      top={72}
      title={title}
      tone={
        outcome === "succeeded"
          ? "ok"
          : outcome === "running"
            ? undefined
            : "down"
      }
      description={terminal ? undefined : t("progress.description")}
      footer={
        <>
          {stalled && (
            <Button variant="ghost" onClick={onClose}>
              {t("progress.dismiss")}
            </Button>
          )}
          {outcome === "succeeded" && (
            <Button variant="primary" onClick={onReload}>
              {t("progress.reload")}
            </Button>
          )}
          {!stalled && (
            <Button variant="ghost" disabled={!terminal} onClick={onClose}>
              {t("progress.close")}
            </Button>
          )}
        </>
      }
    >
      <Stack gap={14}>
        <div className="flex min-w-0 flex-wrap items-center gap-12">
          <span className="text-15 text-ink">
            {inflight.previous ?? "?"} → {inflight.target}
          </span>
          <Hint>
            {t("progress.since", { time: formatClock(elapsed / 1000) })}
          </Hint>
        </div>
        <VerticalSteps steps={steps} />
        {phase === null && !terminal && <Hint>{t("progress.no_phase")}</Hint>}
        {restarting && (
          <InlineNotice tone="info" title={t("progress.restart_title")}>
            {t("progress.restart_body")}
          </InlineNotice>
        )}
        {!terminal && (
          <Hint>
            <span aria-live="polite">
              {[
                t("progress.polling", {
                  seconds: Math.round(polling.intervalMs / 1000),
                }),
                t("progress.attempts", { count: polling.attempts }),
                sinceOk !== null &&
                  t("progress.last_answer", {
                    seconds: Math.round(sinceOk / 1000),
                  }),
                reachable
                  ? t("progress.answering")
                  : t("progress.not_answering"),
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </Hint>
        )}
        {stalled && (
          <InlineNotice tone="warn" title={t("progress.stalled_title")}>
            {t("progress.stalled_body")}
          </InlineNotice>
        )}
        {outcome === "succeeded" && (
          <InlineNotice
            tone="info"
            title={t("progress.succeeded_body", { version: inflight.target })}
          >
            {t("progress.succeeded_hint")}
          </InlineNotice>
        )}
        {(outcome === "failed" || outcome === "rolled_back") && (
          <FailureExplanation
            status={executor}
            inflight={inflight}
            outcome={outcome}
          />
        )}
        <details>
          <summary className="cursor-pointer text-13 text-meta">
            {t("progress.log")}
          </summary>
          {log.length > 0 && (
            <div className="mt-8">
              <Pre>{log.join("\n")}</Pre>
            </div>
          )}
        </details>
      </Stack>
    </Modal>
  );
}
