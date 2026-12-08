"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useId, useState } from "react";

import {
  InlineNotice,
  StatusSign,
  StepBadge,
  type StepState,
} from "@/components/ui";
import { cn } from "@/lib/cn";

import {
  type AlertTone,
  type ChainGroup,
  type ChainProblem,
  type ChainRow,
  type HeadlineAlert,
  headlineTone,
} from "./run-chain-model";
import type { PhaseState, SummaryEntry } from "./run-model";
import { useWhen } from "./when";

const BADGE: Record<PhaseState, StepState> = {
  done: "done",
  current: "current",
  failed: "failed",
  pending: "pending",
  skipped: "pending",
};

const LABEL: Record<PhaseState, string> = {
  done: "font-medium text-ink",
  current: "font-medium text-ink",
  failed: "font-medium text-status-danger",
  pending: "font-normal text-dim",
  skipped: "font-normal text-dim",
};

const ALERT_TEXT: Record<AlertTone, string> = {
  warn: "text-status-warning",
  down: "text-status-danger",
};

/** The cause of a step error in words; an unknown code shows as itself. */
export function useErrorCodeText(): (code: string | null) => string {
  const t = useTranslations("workflows");
  return (code) => {
    if (!code) return t("run.reason_unknown");
    const key = `run.error_codes.${code}`;
    return t.has(key) ? t(key) : code.replace(/_/g, " ");
  };
}

function useDuration(): (ms: number) => string {
  const t = useTranslations("workflows");
  const format = useFormatter();
  return (ms) => {
    if (ms < 100) {
      return t("chain.duration_under", {
        value: format.number(0.1, { minimumFractionDigits: 1 }),
      });
    }
    if (ms < 60_000) {
      return t("chain.duration_seconds", {
        value: format.number(ms / 1000, {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        }),
      });
    }
    const minutes = Math.floor(ms / 60_000);
    if (minutes < 60) {
      return t("chain.duration_minutes", {
        minutes,
        seconds: Math.floor((ms % 60_000) / 1000),
      });
    }
    return t("chain.duration_hours", {
      hours: Math.floor(minutes / 60),
      minutes: minutes % 60,
    });
  };
}

/** One number: value in its own column, so a list of them reads down. */
function Metric({
  entry,
  alert,
  muted = false,
}: {
  entry: SummaryEntry;
  alert?: AlertTone;
  muted?: boolean;
}) {
  const format = useFormatter();
  return (
    <li className="flex items-baseline gap-8 text-13 leading-[1.45]">
      <span className="flex w-6 shrink-0 self-center" aria-hidden="true">
        {alert && <StatusSign tone={alert} />}
      </span>
      <span
        className={cn(
          "min-w-[4ch] shrink-0 text-right tabular-nums",
          alert
            ? cn("font-medium", ALERT_TEXT[alert])
            : muted
              ? "text-meta"
              : "font-medium text-ink",
        )}
      >
        {format.number(entry.value)}
      </span>
      <span
        className={cn(
          "min-w-0 break-words",
          alert
            ? cn("font-medium", ALERT_TEXT[alert])
            : muted
              ? "text-meta"
              : "text-text",
        )}
      >
        {entry.label}
      </span>
    </li>
  );
}

function Problem({ problem }: { problem: ChainProblem }) {
  const text = useErrorCodeText();
  return (
    <li className="flex items-baseline gap-8 text-13 leading-[1.45]">
      <span className="flex w-6 shrink-0 self-center" aria-hidden="true">
        <StatusSign tone={problem.tone} />
      </span>
      <span className="flex min-w-0 flex-col gap-2">
        <span className={cn("font-medium", ALERT_TEXT[problem.tone])}>
          {text(problem.code)}
        </span>
        {problem.message && (
          <span className="text-12 break-words text-meta">
            {problem.message}
          </span>
        )}
      </span>
    </li>
  );
}

function Group({ group }: { group: ChainGroup }) {
  const t = useTranslations("workflows");
  const [open, setOpen] = useState(false);
  const zeroId = useId();
  return (
    <div className="flex flex-col gap-4">
      {group.label && <span className="text-12 text-meta">{group.label}</span>}
      {group.shown.length > 0 && (
        <ul className="flex flex-col gap-2">
          {group.shown.map((entry) => (
            <Metric key={entry.key} entry={entry} alert={entry.alert} />
          ))}
        </ul>
      )}
      {group.zero.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={zeroId}
            onClick={() => setOpen(!open)}
            className="flex cursor-pointer items-center gap-8 self-start rounded-keycap text-12 text-meta hover:text-text focus-visible:ring-focus focus-visible:outline-none"
          >
            <span className="w-6 shrink-0" aria-hidden="true" />
            {open
              ? t("chain.zero_hide")
              : t("chain.zero_show", { count: group.zero.length })}
          </button>
          {open && (
            <ul id={zeroId} className="flex flex-col gap-2">
              {group.zero.map((entry) => (
                <Metric key={entry.key} entry={entry} muted />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function RowMeta({ row }: { row: ChainRow }) {
  const t = useTranslations("workflows");
  const when = useWhen();
  const duration = useDuration();
  if (row.state === "skipped") return <>{t("canvas.phase_skipped")}</>;
  if (row.state === "pending") return <>{t("chain.pending")}</>;
  const parts = [
    row.startedAt ? when(row.startedAt, true) : undefined,
    row.durationMs !== undefined
      ? duration(row.durationMs)
      : row.state === "current"
        ? t("chain.running")
        : undefined,
  ].filter(Boolean);
  return <>{parts.join(" · ")}</>;
}

/** The run's phases (or steps) one below the other, numbers below each. */
export function RunChain({ rows }: { rows: readonly ChainRow[] }) {
  const t = useTranslations("workflows");
  return (
    <ol aria-label={t("chain.title")} className="flex flex-col">
      {rows.map((row, index) => {
        const last = index === rows.length - 1;
        const hasBody = row.problems.length > 0 || row.groups.length > 0;
        return (
          <li
            key={row.id}
            aria-current={row.state === "current" ? "step" : undefined}
            className="flex gap-12"
          >
            <div className="flex w-22 shrink-0 flex-col items-center">
              <StepBadge state={BADGE[row.state]} number={index + 1} />
              {!last && (
                <div
                  aria-hidden="true"
                  className={cn(
                    "my-3 min-h-12 w-1 flex-1",
                    row.state === "done" ? "bg-text" : "bg-line-strong",
                  )}
                />
              )}
            </div>
            <div
              className={cn(
                "flex min-w-0 flex-1 flex-col gap-8",
                !last && "pb-16",
              )}
            >
              <div className="flex min-h-22 flex-wrap items-baseline justify-between gap-x-16 gap-y-2">
                <span
                  className={cn(
                    "min-w-0 text-14 leading-[22px] break-words",
                    LABEL[row.state],
                  )}
                >
                  {row.label}
                  {row.state === "failed" && (
                    <span className="sr-only">
                      {` (${t("chain.state_failed")})`}
                    </span>
                  )}
                </span>
                <span className="text-12 whitespace-nowrap text-meta tabular-nums">
                  <RowMeta row={row} />
                </span>
              </div>
              {hasBody && (
                <div className="flex flex-col gap-8">
                  {row.problems.length > 0 && (
                    <ul className="flex flex-col gap-4">
                      {row.problems.map((problem, at) => (
                        <Problem
                          key={`${problem.stepId}-${at}`}
                          problem={problem}
                        />
                      ))}
                    </ul>
                  )}
                  {row.groups.map((group) => (
                    <Group key={group.stepId} group={group} />
                  ))}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export type RunHeadlineProps = {
  report: boolean;
  /** Messages of the run as the step heads count them. */
  messageTotal: number;
  /** Delivered messages, once every message of a live run is loaded. */
  delivered?: number;
  itemTotal: number;
  alert: { top: HeadlineAlert; more: number } | null;
  /** The run is still going: no verdict on problems yet. */
  active: boolean;
};

function AlertLine({ alert }: { alert: HeadlineAlert }) {
  const t = useTranslations("workflows");
  const format = useFormatter();
  const text = useErrorCodeText();
  const tone = headlineTone(alert);
  const what =
    alert.kind === "problem"
      ? text(alert.problem.code)
      : `${format.number(alert.entry.value)} ${alert.entry.label}`;
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-8">
      <span className="inline-flex items-center gap-7">
        <StatusSign tone={tone} />
        <span className={cn("font-medium", ALERT_TEXT[tone])}>{what}</span>
      </span>
      <span className="text-meta">
        {t("chain.alert_where", { row: alert.row })}
      </span>
    </span>
  );
}

/** What the run came to, in one block above the chain. */
export function RunHeadline({
  report,
  messageTotal,
  delivered,
  itemTotal,
  alert,
  active,
}: RunHeadlineProps) {
  const t = useTranslations("workflows");
  const title = report
    ? t("chain.head_report")
    : delivered !== undefined
      ? t("chain.head_live_sent", { count: delivered })
      : t("chain.head_live", { count: messageTotal });
  const facts = [
    report ? t("chain.would_send", { count: messageTotal }) : undefined,
    t("chain.items", { count: itemTotal }),
  ].filter(Boolean);
  const tone = alert ? headlineTone(alert.top) : undefined;
  return (
    <InlineNotice tone={tone ?? "info"} title={title}>
      <span className="flex flex-col gap-4">
        <span>{facts.join(" · ")}</span>
        {alert ? (
          <span className="flex flex-col gap-2">
            <AlertLine alert={alert.top} />
            {alert.more > 0 && (
              <span className="text-meta">
                {t("chain.alert_more", { count: alert.more })}
              </span>
            )}
          </span>
        ) : (
          !active && <span className="text-meta">{t("chain.no_alerts")}</span>
        )}
        {report && (
          <span className="text-meta">{t("results.report_body")}</span>
        )}
      </span>
    </InlineNotice>
  );
}
