import { describe, expect, it } from "vitest";

import {
  buildChain,
  type ChainInput,
  headlineAlert,
  splitSummary,
  timingOf,
} from "./run-chain-model";
import type { NodeRunState, StepResultHead, SummaryEntry } from "./run-model";

const entry = (
  key: string,
  value: number,
  tone: SummaryEntry["tone"] = "neutral",
): SummaryEntry => ({ key, label: key.replace(/_/g, " "), value, tone });

const head = (summary: SummaryEntry[]): StepResultHead => ({
  summary,
  itemCount: 0,
  messageCount: 0,
});

const at = (seconds: number) =>
  new Date(Date.UTC(2026, 0, 5, 9, 0, seconds)).toISOString();

function input(overrides: Partial<ChainInput> = {}): ChainInput {
  return {
    run: { status: "completed", currentStepId: null },
    steps: [
      { stepId: "load", seq: 1, startedAt: at(0), endedAt: at(2) },
      { stepId: "check", seq: 2, startedAt: at(2), endedAt: at(3) },
      { stepId: "notify", seq: 3, startedAt: at(3), endedAt: at(5) },
    ],
    states: new Map<string, NodeRunState>([
      ["load", "done"],
      ["check", "done"],
      ["notify", "done"],
    ]),
    heads: new Map([
      ["load", head([entry("open", 4, "warning"), entry("skipped", 0)])],
      ["check", head([entry("due", 2), entry("broken_rows", 3, "danger")])],
      ["notify", head([entry("sent", 2, "success")])],
    ]),
    graphSteps: [
      { stepId: "load", label: "Load orders", phase: "read" },
      { stepId: "check", label: "Check dates", phase: "read" },
      { stepId: "notify", label: "Notify", phase: "act" },
    ],
    phases: [
      { id: "read", label: "Read" },
      { id: "act", label: "Act" },
    ],
    unphasedLabel: "Other steps",
    ...overrides,
  };
}

describe("splitSummary", () => {
  it("puts problems first, keeps plugin order otherwise, folds zeros", () => {
    const { shown, zero } = splitSummary([
      entry("a", 5),
      entry("b", 0, "danger"),
      entry("c", 2, "warning"),
      entry("d", 1, "danger"),
      entry("e", 7, "success"),
    ]);
    expect(shown.map((item) => [item.key, item.alert])).toEqual([
      ["d", "down"],
      ["c", "warn"],
      ["a", undefined],
      ["e", undefined],
    ]);
    // A danger tone at zero is no finding.
    expect(zero.map((item) => item.key)).toEqual(["b"]);
  });
});

describe("timingOf", () => {
  it("spans from the first start to the last end", () => {
    expect(
      timingOf([
        { stepId: "x", seq: 2, startedAt: at(4), endedAt: at(9) },
        { stepId: "y", seq: 1, startedAt: at(1), endedAt: at(3) },
      ]),
    ).toEqual({ startedAt: at(1), durationMs: 8000 });
  });

  it("has no duration while a step is still open", () => {
    expect(
      timingOf([{ stepId: "x", seq: 1, startedAt: at(1), endedAt: null }]),
    ).toEqual({ startedAt: at(1) });
  });

  it("has nothing without timestamps", () => {
    expect(timingOf([{ stepId: "x", seq: 1 }])).toEqual({});
  });
});

describe("buildChain", () => {
  it("makes one row per phase with a group per step that has numbers", () => {
    const rows = buildChain(input());
    expect(rows.map((row) => [row.label, row.state, row.durationMs])).toEqual([
      ["Read", "done", 3000],
      ["Act", "done", 2000],
    ]);
    expect(rows[0]?.groups.map((group) => group.label)).toEqual([
      "Load orders",
      "Check dates",
    ]);
    // A single step in its row needs no subheading.
    expect(rows[1]?.groups[0]?.label).toBeUndefined();
  });

  it("without phases lists every graph step, run or not", () => {
    const rows = buildChain(
      input({
        phases: [],
        graphSteps: [
          { stepId: "load", label: "Load orders" },
          { stepId: "later", label: "Later" },
        ],
        steps: [{ stepId: "load", seq: 1 }],
        heads: new Map(),
        states: new Map<string, NodeRunState>([
          ["load", "done"],
          ["later", "skipped"],
        ]),
      }),
    );
    expect(rows.map((row) => [row.label, row.state])).toEqual([
      ["Load orders", "done"],
      ["Later", "skipped"],
    ]);
  });

  it("without a graph falls back to the steps that reported numbers", () => {
    const rows = buildChain(input({ phases: [], graphSteps: [] }));
    expect(rows.map((row) => row.label)).toEqual(["load", "check", "notify"]);
  });

  it("keeps steps the current graph no longer has, after the graph's", () => {
    const rows = buildChain(
      input({
        phases: [],
        graphSteps: [{ stepId: "load", label: "Load orders" }],
      }),
    );
    expect(rows.map((row) => row.label)).toEqual([
      "Load orders",
      "check",
      "notify",
    ]);
    // With phases they land in the implicit last phase.
    const phased = buildChain(
      input({ graphSteps: [{ stepId: "load", phase: "read" }] }),
    );
    expect(phased.map((row) => row.label)).toEqual(["Read", "Other steps"]);
    expect(phased[1]?.groups.map((group) => group.stepId)).toEqual([
      "check",
      "notify",
    ]);
  });

  it("names a failed and a recovered step as problems, causes only", () => {
    const rows = buildChain(
      input({
        run: { status: "failed", currentStepId: "notify" },
        steps: [
          { stepId: "load", seq: 1, errorCode: "await_timeout" },
          { stepId: "notify", seq: 2, errorCode: "action_failed" },
        ],
        states: new Map<string, NodeRunState>([
          ["load", "recovered"],
          ["notify", "failed"],
        ]),
      }),
    );
    expect(rows[0]?.problems).toEqual([
      {
        stepId: "load",
        label: "Load orders",
        code: "await_timeout",
        count: 1,
        tone: "warn",
      },
    ]);
    expect(rows[1]).toMatchObject({
      state: "failed",
      problems: [{ stepId: "notify", code: "action_failed", tone: "down" }],
    });
    // A single step in its row needs no name in front of its cause.
    expect(rows[1]?.problems[0]?.label).toBeUndefined();
  });

  it("counts only the newest execution of a failed step as the failure", () => {
    const rows = buildChain(
      input({
        phases: [],
        graphSteps: [{ stepId: "notify", label: "Notify" }],
        run: { status: "failed", currentStepId: "notify" },
        steps: [
          { stepId: "notify", seq: 1, errorCode: "action_failed" },
          { stepId: "notify", seq: 2, errorCode: "action_failed" },
          { stepId: "notify", seq: 3, errorCode: "action_failed" },
        ],
        states: new Map<string, NodeRunState>([["notify", "failed"]]),
      }),
    );
    expect(rows[0]?.problems).toEqual([
      { stepId: "notify", code: "action_failed", count: 2, tone: "warn" },
      { stepId: "notify", code: "action_failed", count: 1, tone: "down" },
    ]);
  });

  it("marks a row failed when the run failed there without a step error", () => {
    const rows = buildChain(
      input({
        run: {
          status: "failed",
          currentStepId: "notify",
          errorCode: "plugin_unavailable",
          errorMessage: "gone",
        },
        steps: [
          { stepId: "load", seq: 1 },
          { stepId: "notify", seq: 2 },
        ],
        states: new Map<string, NodeRunState>([
          ["load", "done"],
          ["notify", "done"],
        ]),
      }),
    );
    expect(rows[1]).toMatchObject({
      state: "failed",
      problems: [
        {
          stepId: "notify",
          code: "plugin_unavailable",
          count: 1,
          tone: "down",
        },
      ],
    });
  });

  it("tells a waiting row from a running one", () => {
    const rows = buildChain(
      input({
        run: { status: "waiting", currentStepId: "notify" },
        states: new Map<string, NodeRunState>([
          ["load", "done"],
          ["check", "done"],
          ["notify", "waiting"],
        ]),
      }),
    );
    expect(rows[1]).toMatchObject({ state: "current", waiting: true });
    expect(rows[0]?.waiting).toBe(false);
  });
});

describe("headlineAlert", () => {
  const completed = { status: "completed", currentStepId: null } as const;

  it("prefers a failed step, then danger, then warning numbers", () => {
    const alert = headlineAlert(buildChain(input()), completed);
    expect(alert?.top).toMatchObject({
      kind: "number",
      row: "Read",
      entry: { key: "broken_rows", alert: "down" },
    });
    expect(alert?.more).toBe(1);

    const run = { status: "failed", currentStepId: "notify" } as const;
    const failed = headlineAlert(
      buildChain(
        input({
          run,
          steps: [{ stepId: "notify", seq: 1, errorCode: "action_failed" }],
          states: new Map<string, NodeRunState>([["notify", "failed"]]),
        }),
      ),
      run,
    );
    expect(failed?.top).toMatchObject({ kind: "problem", row: "Act" });
  });

  it("names a failed run even when no row holds its step", () => {
    const run = {
      status: "failed",
      currentStepId: null,
      errorCode: "plugin_unavailable",
    } as const;
    const alert = headlineAlert(
      buildChain(input({ run, graphSteps: [], heads: new Map() })),
      run,
    );
    expect(alert?.top).toEqual({
      kind: "problem",
      problem: {
        stepId: "",
        code: "plugin_unavailable",
        count: 1,
        tone: "down",
      },
    });
  });

  it("picks the larger of two numbers of the same weight", () => {
    const alert = headlineAlert(
      buildChain(
        input({
          heads: new Map([
            ["load", head([entry("small", 2, "warning")])],
            ["notify", head([entry("large", 9, "warning")])],
          ]),
        }),
      ),
      completed,
    );
    expect(alert?.top).toMatchObject({ entry: { key: "large" } });
  });

  it("is null when nothing stands out", () => {
    expect(
      headlineAlert(
        buildChain(
          input({ heads: new Map([["notify", head([entry("sent", 3)])]]) }),
        ),
        completed,
      ),
    ).toBeNull();
  });
});
