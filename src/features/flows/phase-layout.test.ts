import { describe, expect, it } from "vitest";

import {
  bandsFor,
  labelledBands,
  NODE_WIDTH,
  phaseLayout,
  TRIGGER_BAND,
  UNPHASED,
} from "./phase-layout";

const PHASES = [
  { id: "read", label: "Pleo lesen" },
  { id: "notify", label: "Benachrichtigen", description: "Teams" },
];

describe("phase layout", () => {
  it("puts each phase in its own row below the trigger", () => {
    const layout = phaseLayout(
      [
        { id: "a", phase: "read" },
        { id: "b", phase: "notify" },
        { id: "c", phase: "notify" },
        { id: "d" },
      ],
      PHASES,
    );
    const a = layout.steps.get("a");
    const b = layout.steps.get("b");
    const c = layout.steps.get("c");
    const d = layout.steps.get("d");
    expect(a && b && c && d).toBeTruthy();
    expect(layout.trigger.y).toBeLessThan(a?.y ?? 0);
    expect(a?.y).toBeLessThan(b?.y ?? 0);
    expect(b?.y).toBe(c?.y);
    expect(c?.x).toBeGreaterThanOrEqual((b?.x ?? 0) + NODE_WIDTH);
    expect(d?.y).toBeGreaterThan(b?.y ?? 0);
  });

  it("stacks a chain inside a phase and keeps a branch side by side", () => {
    const layout = phaseLayout(
      [
        { id: "remind", phase: "notify" },
        { id: "escalate", phase: "notify" },
        { id: "summary", phase: "notify" },
        { id: "weekly", phase: "notify" },
      ],
      PHASES,
      [
        { source: "remind", target: "escalate" },
        { source: "escalate", target: "summary" },
        { source: "escalate", target: "weekly" },
      ],
    );
    const at = (id: string) => layout.steps.get(id);
    expect(at("remind")?.y).toBeLessThan(at("escalate")?.y ?? 0);
    expect(at("escalate")?.y).toBeLessThan(at("summary")?.y ?? 0);
    expect(at("summary")?.y).toBe(at("weekly")?.y);
    expect(at("weekly")?.x).toBeGreaterThan(at("summary")?.x ?? 0);
  });

  it("survives a cycle inside a phase", () => {
    const layout = phaseLayout(
      [
        { id: "a", phase: "read" },
        { id: "b", phase: "read" },
      ],
      PHASES,
      [
        { source: "a", target: "b" },
        { source: "b", target: "a" },
      ],
    );
    expect(layout.steps.size).toBe(2);
  });

  it("skips empty phases without leaving a gap", () => {
    const layout = phaseLayout([{ id: "b", phase: "notify" }], PHASES);
    const onlyRow = phaseLayout([{ id: "a", phase: "read" }], PHASES);
    expect(layout.steps.get("b")?.y).toBe(onlyRow.steps.get("a")?.y);
  });
});

describe("bands", () => {
  it("wraps every row, trigger first, with captions and numbers", () => {
    const bands = bandsFor(
      [
        { id: "a", phase: "read", position: { x: 20, y: 220 } },
        { id: "b", phase: "notify", position: { x: 20, y: 396 } },
        { id: "c", phase: "notify", position: { x: 276, y: 396 } },
        { id: "d", position: { x: 20, y: 572 } },
      ],
      { x: 20, y: 44 },
      PHASES,
    );
    expect(bands.map((band) => band.id)).toEqual([
      TRIGGER_BAND,
      "read",
      "notify",
      UNPHASED,
    ]);
    const widths = new Set(bands.map((band) => band.width));
    expect(widths.size).toBe(1);
    const notify = bands.find((band) => band.id === "notify");
    expect(notify && notify.x <= 20 && notify.y < 396).toBe(true);

    const labelled = labelledBands(bands, PHASES, {
      trigger: { label: "Auslöser" },
      unphased: "Weitere Schritte",
    });
    expect(labelled.map((band) => [band.number, band.label])).toEqual([
      [1, "Auslöser"],
      [2, "Pleo lesen"],
      [3, "Benachrichtigen"],
      [4, "Weitere Schritte"],
    ]);
    expect(labelled[2]?.description).toBe("Teams");
  });

  it("draws nothing for an empty graph", () => {
    expect(bandsFor([], null, PHASES)).toEqual([]);
  });
});
