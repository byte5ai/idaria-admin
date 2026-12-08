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

/**
 * A step that ended with a cause: failed (down) or recovered (warn). The raw
 * message stays in the step table; the chain names the cause only.
 */
export type ChainProblem = {
  stepId: string;
  /** Set only when the row holds more than one step. */
  label?: string;
  code: string | null;
  /** How often the step ended with this cause (loops, repeats). */
  count: number;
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
  /** A step of the row waits on a person. */
  waiting: boolean;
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
  "stepId" | "seq" | "startedAt" | "endedAt" | "errorCode"
>;

type RunFacts = Pick<
  ConductorRun,
  "status" | "currentStepId" | "errorCode" | "errorMessage"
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
  const started = rows.flatMap((row) => {
    const at = time(row.startedAt);
    return at !== undefined && row.startedAt
      ? [{ iso: row.startedAt, at, end: time(row.endedAt) }]
      : [];
  });
  if (started.length === 0) return {};
  const first = started.reduce((a, b) => (b.at < a.at ? b : a));
  const ends = started.map((row) => row.end);
  if (ends.some((end) => end === undefined)) return { startedAt: first.iso };
  const last = Math.max(...(ends as number[]));
  return { startedAt: first.iso, durationMs: Math.max(0, last - first.at) };
}

/**
 * Causes per step. Only the newest execution of a failed step counts as the
 * failure; earlier executions the run got past are recovered. The same cause
 * of the same step folds into one line with a count.
 */
function problemsOf(
  stepIds: readonly string[],
  input: ChainInput,
  labelOf: (stepId: string) => string | undefined,
): ChainProblem[] {
  const ids = new Set(stepIds);
  const newest = new Map<string, number>();
  for (const row of input.steps) {
    if (ids.has(row.stepId)) {
      newest.set(row.stepId, Math.max(newest.get(row.stepId) ?? 0, row.seq));
    }
  }
  const folded = new Map<string, ChainProblem>();
  for (const row of [...input.steps].sort((a, b) => a.seq - b.seq)) {
    if (!ids.has(row.stepId) || !row.errorCode) continue;
    const tone: AlertTone =
      input.states.get(row.stepId) === "failed" &&
      newest.get(row.stepId) === row.seq
        ? "down"
        : "warn";
    const key = `${row.stepId}\u0000${row.errorCode}\u0000${tone}`;
    const earlier = folded.get(key);
    const label = labelOf(row.stepId);
    folded.set(
      key,
      earlier
        ? { ...earlier, count: earlier.count + 1 }
        : {
            stepId: row.stepId,
            ...(label ? { label } : {}),
            code: row.errorCode,
            count: 1,
            tone,
          },
    );
  }
  const problems = [...folded.values()];
  // A run that failed on a step without a failed step row carries the cause.
  const runStep = input.run.currentStepId;
  const failedHere =
    input.run.status === "failed" &&
    runStep !== null &&
    ids.has(runStep) &&
    !problems.some(
      (problem) => problem.stepId === runStep && problem.tone === "down",
    );
  if (!failedHere) return problems;
  const label = labelOf(runStep);
  return [
    ...problems,
    {
      stepId: runStep,
      ...(label ? { label } : {}),
      code: input.run.errorCode ?? null,
      count: 1,
      tone: "down",
    },
  ];
}

export type ChainInput = {
  run: RunFacts;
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
  const several = stepIds.length > 1;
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
  const problems = problemsOf(stepIds, input, (stepId) =>
    several ? labelOf(stepId) : undefined,
  );
  const own = new Set(stepIds);
  const state = problems.some((problem) => problem.tone === "down")
    ? "failed"
    : phaseState(stepIds, input.states);
  return {
    id,
    label,
    state,
    waiting:
      state === "current" &&
      stepIds.some((stepId) => input.states.get(stepId) === "waiting"),
    ...timingOf(input.steps.filter((row) => own.has(row.stepId))),
    groups,
    problems,
  };
}

/**
 * The graph's steps, then steps the run executed that the current graph no
 * longer has (renamed or removed since): their numbers and causes stay.
 */
function stepsOfRun(input: ChainInput): ChainInput["graphSteps"] {
  const known = new Set(input.graphSteps.map((step) => step.stepId));
  const extra = [
    ...[...input.steps].sort((a, b) => a.seq - b.seq).map((row) => row.stepId),
    ...input.heads.keys(),
  ].filter((stepId) => {
    if (known.has(stepId)) return false;
    known.add(stepId);
    return true;
  });
  return [...input.graphSteps, ...extra.map((stepId) => ({ stepId }))];
}

/** One row per phase that holds steps; without phases one row per step. */
export function buildChain(input: ChainInput): ChainRow[] {
  const steps = stepsOfRun(input);
  const full = { ...input, graphSteps: steps };
  if (input.phases.length === 0) {
    return steps.map((step) =>
      rowOf(step.stepId, step.label ?? step.stepId, [step.stepId], full),
    );
  }
  return groupByPhase(steps, input.phases)
    .filter((group) => group.steps.length > 0)
    .map((group) =>
      rowOf(
        group.phaseId,
        group.phaseId === UNPHASED
          ? input.unphasedLabel
          : (input.phases.find((phase) => phase.id === group.phaseId)?.label ??
              group.phaseId),
        group.steps.map((step) => step.stepId),
        full,
      ),
    );
}

/** `row` is absent for a run that failed outside every listed step. */
export type HeadlineAlert =
  | { kind: "problem"; row?: string; problem: ChainProblem }
  | { kind: "number"; row: string; entry: ChainAlert };

/**
 * The one thing to look at first: a failed step, else the largest danger
 * number, else the largest warning, else a recovered step. `more` counts the
 * other problems and alert numbers of the run. A failed run always has one.
 */
export function headlineAlert(
  rows: readonly ChainRow[],
  run: RunFacts,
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
  const failedSomewhere = problems.some(
    (item) => item.kind === "problem" && item.problem.tone === "down",
  );
  const runFailure: HeadlineAlert[] =
    run.status === "failed" && !failedSomewhere
      ? [
          {
            kind: "problem",
            problem: {
              stepId: run.currentStepId ?? "",
              code: run.errorCode ?? null,
              count: 1,
              tone: "down",
            },
          },
        ]
      : [];
  const rank = (item: HeadlineAlert): number =>
    item.kind === "problem"
      ? item.problem.tone === "down"
        ? 4
        : 1
      : item.entry.alert === "down"
        ? 3
        : 2;
  const all = [...runFailure, ...problems, ...numbers];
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
