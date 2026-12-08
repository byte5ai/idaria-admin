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
import type { ConductorRun } from "@/lib/core/api";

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

/**
 * As in `VerticalSteps`, except that rows not run use `text-meta`: they carry
 * content here (a label and „nicht ausgeführt“), and `text-dim` is below AA.
 */
const LABEL: Record<PhaseState, string> = {
  done: "font-normal text-text",
  current: "font-medium text-ink",
  failed: "font-medium text-status-danger",
  pending: "font-normal text-meta",
  skipped: "font-normal text-meta",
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
    // Round first, so 59.97 s reads „1 min 0 s“, not „60,0 s“.
    const tenths = Math.round(ms / 100);
    if (tenths < 1) {
      return t("chain.duration_under", {
        value: format.number(0.1, { minimumFractionDigits: 1 }),
      });
    }
    if (tenths < 600) {
      return t("chain.duration_seconds", {
        value: format.number(tenths / 10, {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        }),
      });
    }
    const seconds = Math.round(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) {
      return t("chain.duration_minutes", { minutes, seconds: seconds % 60 });
    }
    return t("chain.duration_hours", {
      hours: Math.floor(minutes / 60),
      minutes: minutes % 60,
    });
  };
}

/** Tone in words for screen readers; the sign alone is only color. */
function ToneWord({ tone }: { tone: AlertTone }) {
  const t = useTranslations("workflows");
  return (
    <span className="sr-only">
      {t(tone === "down" ? "chain.tone_down" : "chain.tone_warn")}{" "}
    </span>
  );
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
  const tone = alert
    ? cn("font-medium", ALERT_TEXT[alert])
    : muted
      ? "text-meta"
      : undefined;
  return (
    <li className="flex items-baseline gap-8 text-13 leading-[1.45]">
      <span className="flex w-6 shrink-0 self-center" aria-hidden="true">
        {alert && <StatusSign tone={alert} />}
      </span>
      {alert && <ToneWord tone={alert} />}
      <span
        className={cn(
          "min-w-[4ch] shrink-0 text-right tabular-nums",
          tone ?? "font-medium text-ink",
        )}
      >
        {format.number(entry.value)}
      </span>{" "}
      <span className={cn("min-w-0 break-words", tone ?? "text-text")}>
        {entry.label}
      </span>
    </li>
  );
}

function Problem({ problem }: { problem: ChainProblem }) {
  const t = useTranslations("workflows");
  const text = useErrorCodeText();
  const cause = text(problem.code);
  return (
    <li className="flex flex-wrap items-baseline gap-x-8 text-13 leading-[1.45]">
      <span className="flex w-6 shrink-0 self-center" aria-hidden="true">
        <StatusSign tone={problem.tone} />
      </span>
      <ToneWord tone={problem.tone} />
      <span className={cn("min-w-0 font-medium", ALERT_TEXT[problem.tone])}>
        {problem.label
          ? t("chain.problem_step", { step: problem.label, cause })
          : cause}
      </span>
      {problem.count > 1 && (
        <>
          {" "}
          <span className="text-12 text-meta tabular-nums">
            {t("chain.problem_count", { count: problem.count })}
          </span>
        </>
      )}
      {problem.tone === "warn" && (
        <>
          {" "}
          <span className="text-12 text-meta">
            {t("canvas.state_recovered")}
          </span>
        </>
      )}
    </li>
  );
}

function Group({ group }: { group: ChainGroup }) {
  const t = useTranslations("workflows");
  const [open, setOpen] = useState(false);
  const labelId = useId();
  const zeroId = useId();
  return (
    <div className="flex flex-col gap-4">
      {group.label && (
        <span id={labelId} className="text-12 text-meta">
          {group.label}
        </span>
      )}
      {group.shown.length > 0 && (
        <ul
          role="list"
          aria-labelledby={group.label ? labelId : undefined}
          className="flex flex-col gap-2"
        >
          {group.shown.map((entry, index) => (
            <Metric
              key={`${entry.key}-${index}`}
              entry={entry}
              alert={entry.alert}
            />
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
            className="flex cursor-pointer items-center gap-8 self-start text-12 text-meta hover:text-text"
          >
            <span className="w-6 shrink-0" aria-hidden="true" />
            {open
              ? t("chain.zero_hide")
              : t("chain.zero_show", { count: group.zero.length })}
          </button>
          <ul
            id={zeroId}
            role="list"
            hidden={!open}
            className="flex flex-col gap-2"
          >
            {group.zero.map((entry, index) => (
              <Metric key={`${entry.key}-${index}`} entry={entry} muted />
            ))}
          </ul>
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
  if (row.state === "pending") return <>{t("canvas.phase_pending")}</>;
  const parts = [
    row.startedAt ? when(row.startedAt, true) : undefined,
    row.durationMs !== undefined
      ? duration(row.durationMs)
      : row.state === "current"
        ? t(row.waiting ? "canvas.state_waiting" : "canvas.phase_current")
        : undefined,
  ].filter(Boolean);
  return <>{parts.join(" · ")}</>;
}

/** The run's phases (or steps) one below the other, numbers below each. */
export function RunChain({ rows }: { rows: readonly ChainRow[] }) {
  const t = useTranslations("workflows");
  return (
    <ol role="list" aria-label={t("chain.title")} className="flex flex-col">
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
                    <span className="sr-only"> {t("chain.sr_failed")}</span>
                  )}
                </span>{" "}
                <span className="text-12 whitespace-nowrap text-meta tabular-nums">
                  <RowMeta row={row} />
                </span>
              </div>
              {hasBody && (
                <div className="flex flex-col gap-8">
                  {row.problems.length > 0 && (
                    <ul role="list" className="flex flex-col gap-4">
                      {row.problems.map((problem, at) => (
                        <Problem
                          key={`${problem.stepId}-${problem.code}-${at}`}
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

function AlertLine({ alert }: { alert: HeadlineAlert }) {
  const t = useTranslations("workflows");
  const format = useFormatter();
  const text = useErrorCodeText();
  const tone = headlineTone(alert);
  const what =
    alert.kind === "problem"
      ? text(alert.problem.code)
      : t("chain.alert_number", {
          value: format.number(alert.entry.value),
          label: alert.entry.label,
        });
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-8">
      <span className="inline-flex items-center gap-7">
        <StatusSign tone={tone} />
        <ToneWord tone={tone} />
        <span className={cn("font-medium tabular-nums", ALERT_TEXT[tone])}>
          {what}
        </span>
      </span>
      {alert.row && (
        <>
          {" "}
          <span className="text-meta">
            {t("chain.alert_where", { row: alert.row })}
          </span>
        </>
      )}
    </span>
  );
}

export type RunHeadlineProps = {
  report: boolean;
  /** Messages of the run as the step heads count them. */
  messageTotal: number;
  itemTotal: number;
  alert: { top: HeadlineAlert; more: number } | null;
  status: ConductorRun["status"];
};

const ACTIVE: ReadonlySet<ConductorRun["status"]> = new Set([
  "running",
  "waiting",
]);

/** What the run came to, in one block above the chain. */
export function RunHeadline({
  report,
  messageTotal,
  itemTotal,
  alert,
  status,
}: RunHeadlineProps) {
  const t = useTranslations("workflows");
  const title = report
    ? t("chain.head_report")
    : t("chain.head_live", { count: messageTotal });
  const facts = [
    report ? t("chain.would_send", { count: messageTotal }) : undefined,
    t("chain.items", { count: itemTotal }),
  ].filter(Boolean);
  return (
    <InlineNotice
      tone={alert ? headlineTone(alert.top) : "info"}
      title={title}
      // A polled run changes under the reader: announce the end result only.
      live={!ACTIVE.has(status)}
    >
      <span className="flex flex-col gap-4">
        <span className="tabular-nums">{facts.join(" · ")}</span>
        {alert ? (
          <span className="flex flex-col gap-2">
            <AlertLine alert={alert.top} />
            {alert.more > 0 && (
              <span className="text-meta tabular-nums">
                {t("chain.alert_more", { count: alert.more })}
              </span>
            )}
          </span>
        ) : (
          status === "completed" && (
            <span className="text-meta">{t("chain.no_alerts")}</span>
          )
        )}
        {report && (
          <span className="text-meta">{t("results.report_body")}</span>
        )}
      </span>
    </InlineNotice>
  );
}
