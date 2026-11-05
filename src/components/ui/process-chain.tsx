"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Code } from "./code";
import { Row, Stack } from "./layout";
import { InlineNotice } from "./notice";
import { Status, type StatusTone } from "./status";
import { Table, TableScroll, Td, Th } from "./table";
import { formatClock, useNow } from "./use-now";
import { type StepItem, WizardSteps } from "./wizard-steps";

export type ProcessStep = StepItem & {
  /** Start of a running step, in ms. Shows the live counter „seit 0:14“. */
  startedAt?: number;
};

export type ProcessRetry = {
  attempt: number;
  max: number;
  /** Next attempt, in ms. Shows a live countdown. */
  nextAt?: number;
  /** Fixed remaining time instead of `nextAt`. */
  nextIn?: string;
  /** What the job waits for. */
  reason?: ReactNode;
};

export type ProcessLogEntry = {
  time: string;
  step: ReactNode;
  status: { tone: StatusTone; label: ReactNode };
  note?: ReactNode;
};

export type ProcessChainProps = {
  steps: readonly ProcessStep[];
  retry?: ProcessRetry;
  log?: readonly ProcessLogEntry[];
};

/** Technical job: chain with beam. No agent dot here. */
export function ProcessChain({ steps, retry, log }: ProcessChainProps) {
  const t = useTranslations("global");
  const ticking =
    steps.some((step) => step.startedAt) || Boolean(retry?.nextAt);
  const now = useNow(1000, ticking);

  const chain = steps.map((step) => ({
    ...step,
    meta:
      step.startedAt && now !== null
        ? t("process.since", {
            time: formatClock((now - step.startedAt) / 1000),
          })
        : step.meta,
  }));

  const nextIn =
    retry?.nextIn ??
    (retry?.nextAt && now !== null
      ? formatClock((retry.nextAt - now) / 1000)
      : undefined);

  return (
    <Stack>
      <WizardSteps steps={chain} />
      {retry && (
        <Row gap={16}>
          <Status tone="warn">
            {t("process.attempt_failed", {
              attempt: retry.attempt,
              max: retry.max,
            })}
          </Status>
          <span className="text-13 leading-[1.45] text-meta">
            {nextIn && (
              <>
                {t("process.next_in")}{" "}
                <span className="text-ink tabular-nums">{nextIn}</span>
              </>
            )}
            {nextIn && retry.reason && " · "}
            {retry.reason}
          </span>
        </Row>
      )}
      {log && (
        <TableScroll>
          <Table>
            <thead>
              <tr>
                <Th>{t("process.column_time")}</Th>
                <Th>{t("process.column_step")}</Th>
                <Th>{t("process.column_status")}</Th>
                <Th>{t("process.column_note")}</Th>
              </tr>
            </thead>
            <tbody>
              {log.map((entry, index) => (
                <tr key={index}>
                  <Td strong>
                    <Code>{entry.time}</Code>
                  </Td>
                  <Td>{entry.step}</Td>
                  <Td>
                    <Status tone={entry.status.tone}>
                      {entry.status.label}
                    </Status>
                  </Td>
                  <Td>{entry.note ?? "–"}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableScroll>
      )}
    </Stack>
  );
}

export type ProcessParkedProps = {
  title: ReactNode;
  children?: ReactNode;
  /** The way on, usually a `Button size={32}` that resumes the chain. */
  action?: ReactNode;
};

/**
 * Parked is not failed: nothing is lost and the chain resumes where it stands.
 * Goes below the pane with the chain.
 */
export function ProcessParked({ title, children, action }: ProcessParkedProps) {
  return (
    <InlineNotice tone="warn" title={title} actions={action}>
      {children}
    </InlineNotice>
  );
}
