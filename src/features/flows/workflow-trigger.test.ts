/** ADR 0435 — the workflow trigger in the designer and in the run view. */
import { describe, expect, it } from "vitest";

import type { ConductorRunListEntry } from "@/lib/core/api";

import { GraphFieldError, hydrateGraph, serializeGraph } from "./graph";
import { followUpsOf } from "./workflow-chain-api";
import {
  followsWorkflow,
  hasPassProblems,
  passRowProblem,
  readWorkflowTriggerSource,
  runHref,
  sourceCandidates,
} from "./workflow-trigger";

const graphWith = (trigger: Record<string, unknown>) => ({
  entryStepId: "",
  steps: [],
  transitions: [],
  triggers: [trigger],
});

const triggerOf = (graph: unknown) =>
  (graph as { triggers: Record<string, unknown>[] }).triggers[0] ?? {};

const STORED = {
  id: "after-intake",
  kind: "workflow",
  sourceWorkflows: ["invoice-intake"],
  outcomes: ["completed", "failed"],
  filter: { op: "gt", path: "ctx.steps.read.output.openCount", value: 0 },
  pass: { batchId: "steps.read.output.batchId" },
};

describe("workflow trigger draft", () => {
  it("survives a round trip unchanged", () => {
    const hydrated = hydrateGraph(graphWith(STORED));
    expect(hydrated?.trigger.kind).toBe("workflow");
    expect(hydrated?.trigger.foreignKind).toBeNull();
    const out = triggerOf(serializeGraph([], [], hydrated!.trigger));
    expect(out).toEqual({ ...STORED, id: "tr" });
  });

  it("defaults outcomes to completed and leaves out empty pass and filter", () => {
    const hydrated = hydrateGraph(
      graphWith({ id: "tr", kind: "workflow", sourceWorkflows: ["a", "a"] }),
    )!;
    const out = triggerOf(serializeGraph([], [], hydrated.trigger));
    expect(out).toEqual({
      id: "tr",
      kind: "workflow",
      sourceWorkflows: ["a"],
      outcomes: ["completed"],
    });
  });

  it("drops the workflow fields when the kind changes", () => {
    const hydrated = hydrateGraph(graphWith(STORED))!;
    const out = triggerOf(
      serializeGraph([], [], { ...hydrated.trigger, kind: "manual" }),
    );
    expect(out).toEqual({ id: "tr", kind: "manual" });
  });

  it("names the trigger when the filter is no JSON", () => {
    const hydrated = hydrateGraph(graphWith(STORED))!;
    expect(() =>
      serializeGraph([], [], {
        ...hydrated.trigger,
        workflow: { ...hydrated.trigger.workflow, filter: "{broken" },
      }),
    ).toThrow(GraphFieldError);
  });

  it("never turns the workflow filter into an event filter", () => {
    const hydrated = hydrateGraph(graphWith(STORED))!;
    const out = triggerOf(
      serializeGraph([], [], {
        ...hydrated.trigger,
        kind: "event",
        eventId: "x.y",
      }),
    );
    expect(out).toEqual({ id: "tr", kind: "event", eventId: "x.y" });
  });

  it("keeps an event filter on an event trigger", () => {
    const filter = { op: "exists", path: "payload.id" };
    const hydrated = hydrateGraph(
      graphWith({ id: "tr", kind: "event", eventId: "x.y", filter }),
    )!;
    expect(triggerOf(serializeGraph([], [], hydrated.trigger))).toEqual({
      id: "tr",
      kind: "event",
      eventId: "x.y",
      filter,
    });
  });

  it("keeps a refused kind readable but not editable", () => {
    const hydrated = hydrateGraph(graphWith({ id: "c", kind: "channel" }))!;
    expect(hydrated.trigger.foreignKind).toBe("channel");
  });
});

describe("passRowProblem", () => {
  const row = (key: string, path: string, id = key) => ({ id, key, path });
  it("accepts a plain key with a path", () => {
    expect(passRowProblem(row("batchId", "steps.read.output.id"), [])).toBe(
      null,
    );
  });
  it("flags keys, empty paths, the transcript and duplicates", () => {
    expect(passRowProblem(row("a.b", "x"), [])).toBe("key");
    expect(passRowProblem(row("1a", "x"), [])).toBe("key");
    expect(passRowProblem(row("__proto__", "x"), [])).toBe("key");
    expect(passRowProblem(row("a", " "), [])).toBe("path_empty");
    expect(passRowProblem(row("a", "transcriptText"), [])).toBe("transcript");
    expect(passRowProblem(row("a", "ctx.steps.x.id"), [])).toBe("prefix");
    expect(passRowProblem(row("a", "stepResult.outcome"), [])).toBe("prefix");
    const first = row("a", "x", "1");
    const second = row("a", "y", "2");
    expect(passRowProblem(first, [first, second])).toBeNull();
    expect(passRowProblem(second, [first, second])).toBe("duplicate");
  });
  it("blocks publishing a duplicate key that would be lost", () => {
    expect(hasPassProblems([row("a", "x", "1"), row("a", "y", "2")])).toBe(
      true,
    );
    expect(hasPassProblems([row("a", "x", "1"), row("b", "y", "2")])).toBe(
      false,
    );
  });

  it("leaves an empty row alone", () => {
    expect(passRowProblem(row("", ""), [])).toBeNull();
  });
});

describe("sourceCandidates", () => {
  it("offers neither the own workflow, ephemeral ones nor chosen ones", () => {
    const list = [
      { slug: "own", name: "Own" },
      { slug: "eph-1", name: "Generated" },
      { slug: "chosen", name: "Chosen" },
      { slug: "other", name: "Other" },
    ];
    expect(sourceCandidates(list, "own", ["chosen"])).toEqual([
      { slug: "other", name: "Other" },
    ]);
  });
});

const run = (
  id: string,
  triggerKind: string,
  triggerSource: unknown,
): ConductorRunListEntry =>
  ({
    id,
    workflowVersionId: "v",
    status: "completed",
    currentStepId: null,
    context: {},
    triggerKind,
    triggerSource,
    startedAt: "2026-12-08T09:00:00.000Z",
    endedAt: null,
  }) as ConductorRunListEntry;

describe("run chain", () => {
  const source = {
    sourceRunId: "run-1",
    sourceWorkflowId: "w-1",
    sourceWorkflowSlug: "invoice-intake",
    outcome: "failed",
    triggerId: "tr",
    depth: 2,
    chain: ["w-0", "w-1"],
    origin: null,
  };

  it("reads the source of a follow-up run", () => {
    expect(readWorkflowTriggerSource("workflow", source)).toEqual({
      sourceRunId: "run-1",
      sourceWorkflowSlug: "invoice-intake",
      outcome: "failed",
      depth: 2,
    });
  });

  it("reads no source for other runs or a malformed one", () => {
    expect(readWorkflowTriggerSource("cron", source)).toBeNull();
    expect(readWorkflowTriggerSource("workflow", null)).toBeNull();
    expect(
      readWorkflowTriggerSource("workflow", { sourceRunId: "x" }),
    ).toBeNull();
  });

  it("finds the follow-ups of one run", () => {
    const entries = [
      run("a", "workflow", source),
      run("b", "workflow", { ...source, sourceRunId: "run-2" }),
      run("c", "manual", null),
    ];
    expect(followUpsOf(entries, "run-1").map((item) => item.id)).toEqual(["a"]);
  });

  it("knows which graphs follow a workflow", () => {
    expect(followsWorkflow(graphWith(STORED), "invoice-intake")).toBe(true);
    expect(followsWorkflow(graphWith(STORED), "other")).toBe(false);
    expect(followsWorkflow({ triggers: "x" }, "invoice-intake")).toBe(false);
    expect(followsWorkflow(null, "invoice-intake")).toBe(false);
  });

  it("links a run to its workflow's designer", () => {
    expect(runHref("a b", "r/1")).toBe("/flows/workflows/a%20b?run=r%2F1");
  });
});
