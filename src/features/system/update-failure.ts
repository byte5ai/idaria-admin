import type {
  UpdaterFailure,
  UpdaterPhase,
  UpdateStatus,
} from "@/lib/core/api";

/** The stepper's rows, in job order. `rollback` replaces the tail. */
export const UPDATE_STEPS = [
  "resolve",
  "preflight",
  "pin",
  "replace",
  "health_gate",
] as const;

export type UpdateStep = (typeof UPDATE_STEPS)[number];
export type StepState = "done" | "current" | "pending" | "failed";

/**
 * A `null` phase while updating (older sidecar) marks nothing current, so the
 * dialog shows the generic line instead of a stepper that lies.
 */
export function stepStates(
  phase: UpdaterPhase | null | undefined,
  failure: UpdaterFailure | null | undefined,
  terminal: boolean,
  failedWithoutReason = false,
): Record<UpdateStep, StepState> {
  const out = {} as Record<UpdateStep, StepState>;
  const steps: readonly string[] = UPDATE_STEPS;
  const phaseRow =
    phase !== null && phase !== undefined && steps.includes(phase)
      ? (phase as UpdateStep)
      : null;
  const failedAt: UpdateStep | null =
    failure?.kind === "health_gate"
      ? "health_gate"
      : failure?.kind === "replace"
        ? "replace"
        : terminal && failedWithoutReason
          ? phaseRow
          : null;
  const phaseIndex =
    phase === null || phase === undefined
      ? -1
      : phase === "done" || phase === "rollback"
        ? UPDATE_STEPS.length
        : UPDATE_STEPS.indexOf(phase);
  UPDATE_STEPS.forEach((step, index) => {
    if (failedAt !== null && step === failedAt) {
      out[step] = "failed";
    } else if (failedAt !== null && index > UPDATE_STEPS.indexOf(failedAt)) {
      out[step] = "pending";
    } else if (
      index < phaseIndex ||
      (terminal && failedAt === null && phaseIndex >= index)
    ) {
      out[step] = "done";
    } else if (index === phaseIndex && !terminal) {
      out[step] = "current";
    } else {
      out[step] = "pending";
    }
  });
  return out;
}

export type DecodedFailure =
  | { kind: "never_reachable" }
  | { kind: "version_never_matched"; observedVersion: string }
  | { kind: "replace"; service: string | null }
  | { kind: "unknown"; message: string };

export function decodeFailure(
  failure: UpdaterFailure | null | undefined,
  error: string | undefined,
): DecodedFailure {
  if (failure?.kind === "health_gate") {
    if (failure.reason === "never_reachable") {
      return { kind: "never_reachable" };
    }
    if (failure.reason === "version_never_matched") {
      return {
        kind: "version_never_matched",
        observedVersion: failure.observedVersion ?? "?",
      };
    }
    return { kind: "unknown", message: error ?? failure.reason };
  }
  if (failure?.kind === "replace") {
    return { kind: "replace", service: failure.service };
  }
  // Older sidecar: the only signal is the English trail line.
  if (error !== undefined && /never_reachable/.test(error)) {
    return { kind: "never_reachable" };
  }
  return { kind: "unknown", message: error ?? "" };
}

export type Outcome = "running" | "succeeded" | "rolled_back" | "failed";

export type InflightUpdate = {
  target: string;
  previous: string | null;
  /** Epoch ms when this browser issued the trigger. */
  startedAt: number;
};

const CLOCK_SKEW_MS = 60_000;

/** The sidecar keeps its last job: an old `rolled_back` is not this run. */
export function describesThisRun(
  executor: UpdateStatus["executor"] | undefined,
  inflight: InflightUpdate,
): boolean {
  if (!executor?.reachable) return false;
  if (executor.targetVersion !== inflight.target) return false;
  if (typeof executor.finishedAt === "string") {
    const finished = Date.parse(executor.finishedAt);
    if (!Number.isNaN(finished) && finished < inflight.startedAt) return false;
  }
  if (typeof executor.startedAt !== "string") return true;
  const started = Date.parse(executor.startedAt);
  return Number.isNaN(started) || started >= inflight.startedAt - CLOCK_SKEW_MS;
}

export function deriveOutcome(
  status: UpdateStatus | null,
  inflight: InflightUpdate,
): Outcome {
  if (status === null) return "running";
  if (status.current.version === inflight.target) return "succeeded";
  const executor = status.executor;
  if (!describesThisRun(executor, inflight)) return "running";
  if (executor.state === "rolled_back") return "rolled_back";
  if (executor.state === "failed") return "failed";
  if (executor.state === "succeeded") return "succeeded";
  return "running";
}
