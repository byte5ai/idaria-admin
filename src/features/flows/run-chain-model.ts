/**
 * ADR 0417 — the run's chain as a vertical list: one row per phase (or step),
 * its numbers split into what happened and what stayed at zero, problems first.
 * Pure, so the list and its tests read the same thing.
 */
import type { ConductorRun, ConductorRunStep } from "@/lib/core/api";

import {
  type GraphPhase,
  groupByPhase,
  type NodeRunState,
  type PhaseState,
  phaseState,
  type StepResultHead,
  type SummaryEntry,
  type SummaryTone,
  UNPHASED,
} from "./run-model";

export type AlertTone = "warn" | "down";

/** A number worth a look: a warning or danger tone with a value above zero. */
export type ChainAlert = SummaryEntry & { alert: AlertTone };

/** A step that ended with a cause: failed (down) or recovered (warn). */
export type ChainProblem = {
  stepId: string;
  code: string | null;
  message?: string;
  tone: AlertTone;
};

export type ChainGroup = {
  stepId: string;
  /** Set only when the row holds more than one step with numbers. */
  label?: string;
  /** Above zero, problems first (danger, then warning), else in plugin order. */
  shown: (SummaryEntry & { alert?: AlertTone })[];
  /** Zero values, folded away behind „+ n ohne Treffer“. */
  zero: SummaryEntry[];
};

export type ChainRow = {
  id: string;
  label: string;
  state: PhaseState;
  startedAt?: string;
  /** Only when every executed step of the row has ended. */
  durationMs?: number;
  groups: ChainGroup[];
  problems: ChainProblem[];
};

const ALERT_OF: Partial<Record<SummaryTone, AlertTone>> = {
  warning: "warn",
  danger: "down",
};

const ALERT_RANK: Record<AlertTone, number> = { down: 2, warn: 1 };

export function alertOf(entry: SummaryEntry): AlertTone | undefined {
  return entry.value > 0 ? ALERT_OF[entry.tone] : undefined;
}

/** Splits a step's summary: shown values (problems first) and zero values. */
export function splitSummary(
  summary: readonly SummaryEntry[],
): Pick<ChainGroup, "shown" | "zero"> {
  const shown = summary
    .filter((entry) => entry.value > 0)
    .map((entry, index) => ({ entry, index, alert: alertOf(entry) }))
    .sort(
      (a, b) =>
        (b.alert ? ALERT_RANK[b.alert] : 0) -
          (a.alert ? ALERT_RANK[a.alert] : 0) || a.index - b.index,
    )
    .map(({ entry, alert }) => (alert ? { ...entry, alert } : entry));
  return { shown, zero: summary.filter((entry) => entry.value <= 0) };
}

type StepTiming = Pick<
  ConductorRunStep,
  "stepId" | "seq" | "startedAt" | "endedAt" | "errorCode" | "errorMessage"
>;

const time = (iso: string | null | undefined): number | undefined => {
  if (!iso) return undefined;
  const value = Date.parse(iso);
  return Number.isNaN(value) ? undefined : value;
};

/** Start of the first execution and the span to the last end, if all ended. */
export function timingOf(
  rows: readonly StepTiming[],
): Pick<ChainRow, "startedAt" | "durationMs"> {
  const starts = rows
    .map((row) => ({ iso: row.startedAt, at: time(row.startedAt) }))
    .filter((entry): entry is { iso: string; at: number } => Boolean(entry.at));
  if (starts.length === 0) return {};
  const first = starts.reduce((a, b) => (b.at < a.at ? b : a));
  const ends = rows.map((row) => time(row.endedAt));
  if (ends.some((end) => end === undefined)) return { startedAt: first.iso };
  const last = Math.max(...(ends as number[]));
  return { startedAt: first.iso, durationMs: Math.max(0, last - first.at) };
}

function problemsOf(
  stepIds: readonly string[],
  rows: readonly StepTiming[],
  states: ReadonlyMap<string, NodeRunState>,
  run: Pick<
    ConductorRun,
    "status" | "currentStepId" | "errorCode" | "errorMessage"
  >,
): ChainProblem[] {
  const ids = new Set(stepIds);
  const fromSteps = rows
    .filter((row) => ids.has(row.stepId) && row.errorCode)
    .map((row): ChainProblem => {
      const failed = states.get(row.stepId) === "failed";
      return {
        stepId: row.stepId,
        code: row.errorCode ?? null,
        ...(row.errorMessage ? { message: row.errorMessage } : {}),
        tone: failed ? "down" : "warn",
      };
    });
  // A run that failed on a step without a step row carries the cause itself.
  const runStep = run.currentStepId;
  const failedWithoutRow =
    run.status === "failed" &&
    runStep &&
    ids.has(runStep) &&
    !fromSteps.some((problem) => problem.stepId === runStep);
  if (!failedWithoutRow) return fromSteps;
  return [
    ...fromSteps,
    {
      stepId: runStep,
      code: run.errorCode ?? null,
      ...(run.errorMessage ? { message: run.errorMessage } : {}),
      tone: "down",
    },
  ];
}

export type ChainInput = {
  run: Pick<
    ConductorRun,
    "status" | "currentStepId" | "errorCode" | "errorMessage"
  >;
  steps: readonly StepTiming[];
  states: ReadonlyMap<string, NodeRunState>;
  heads: ReadonlyMap<string, StepResultHead>;
  graphSteps: readonly { stepId: string; label?: string; phase?: string }[];
  phases: readonly GraphPhase[];
  /** Label of the implicit last phase („Weitere Schritte“). */
  unphasedLabel: string;
};

function rowOf(
  id: string,
  label: string,
  stepIds: readonly string[],
  input: ChainInput,
): ChainRow {
  const labelOf = (stepId: string) =>
    input.graphSteps.find((step) => step.stepId === stepId)?.label ?? stepId;
  const withNumbers = stepIds.filter(
    (stepId) => (input.heads.get(stepId)?.summary.length ?? 0) > 0,
  );
  const groups = withNumbers.map((stepId) => ({
    stepId,
    ...(withNumbers.length > 1 ? { label: labelOf(stepId) } : {}),
    ...splitSummary(input.heads.get(stepId)?.summary ?? []),
  }));
  const own = new Set(stepIds);
  return {
    id,
    label,
    state: phaseState(stepIds, input.states),
    ...timingOf(input.steps.filter((row) => own.has(row.stepId))),
    groups,
    problems: problemsOf(stepIds, input.steps, input.states, input.run),
  };
}

/**
 * One row per phase that holds steps; without phases one row per graph step,
 * or per step with a result when the graph is not known.
 */
export function buildChain(input: ChainInput): ChainRow[] {
  if (input.phases.length === 0) {
    const ids =
      input.graphSteps.length > 0
        ? input.graphSteps.map((step) => step.stepId)
        : [...input.heads.keys()];
    return ids.map((stepId) =>
      rowOf(
        stepId,
        input.graphSteps.find((step) => step.stepId === stepId)?.label ??
          stepId,
        [stepId],
        input,
      ),
    );
  }
  return groupByPhase(input.graphSteps, input.phases)
    .filter((group) => group.steps.length > 0)
    .map((group) =>
      rowOf(
        group.phaseId,
        group.phaseId === UNPHASED
          ? input.unphasedLabel
          : (input.phases.find((phase) => phase.id === group.phaseId)?.label ??
              group.phaseId),
        group.steps.map((step) => step.stepId),
        input,
      ),
    );
}

export type HeadlineAlert =
  | { kind: "problem"; row: string; problem: ChainProblem }
  | { kind: "number"; row: string; entry: ChainAlert };

/**
 * The one thing to look at first: a failed step, else the largest danger
 * number, else the largest warning, else a recovered step. `more` counts the
 * other problems and alert numbers of the run.
 */
export function headlineAlert(
  rows: readonly ChainRow[],
): { top: HeadlineAlert; more: number } | null {
  const problems = rows.flatMap((row) =>
    row.problems.map((problem): HeadlineAlert => ({
      kind: "problem",
      row: row.label,
      problem,
    })),
  );
  const numbers = rows.flatMap((row) =>
    row.groups.flatMap((group) =>
      group.shown.flatMap((entry): HeadlineAlert[] =>
        entry.alert
          ? [
              {
                kind: "number",
                row: row.label,
                entry: { ...entry, alert: entry.alert },
              },
            ]
          : [],
      ),
    ),
  );
  const rank = (item: HeadlineAlert): number =>
    item.kind === "problem"
      ? item.problem.tone === "down"
        ? 4
        : 1
      : item.entry.alert === "down"
        ? 3
        : 2;
  const all = [...problems, ...numbers];
  if (all.length === 0) return null;
  const top = all.reduce((best, item) => {
    const diff = rank(item) - rank(best);
    if (diff !== 0) return diff > 0 ? item : best;
    if (item.kind === "number" && best.kind === "number") {
      return item.entry.value > best.entry.value ? item : best;
    }
    return best;
  });
  return { top, more: all.length - 1 };
}

export const headlineTone = (alert: HeadlineAlert): AlertTone =>
  alert.kind === "problem" ? alert.problem.tone : alert.entry.alert;
