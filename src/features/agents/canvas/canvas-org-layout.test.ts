import { describe, expect, it } from "vitest";

import type { CanvasEdgeSpec } from "./canvas-model";
import {
  AGENT_GAP,
  AREA_HEAD,
  AREA_PAD,
  AREA_WRAP,
  CARD_GAP,
  CARD_WIDTH,
  layoutOrgChart,
  ORG_AGENT_HEIGHT,
  ROW_GAP,
} from "./canvas-org-layout";
import type { OrgNodeSpec, OrgViewGraph } from "./canvas-org-model";

const agent = (slug: string, area: string | null = null): OrgNodeSpec => ({
  id: `agent:${slug}`,
  type: "agent",
  data: {
    slug,
    name: slug,
    enabled: true,
    facilitator: false,
    isDefault: false,
    model: null,
    systems: null,
    broad: false,
    area,
    access: { who: null, named: 0, channels: null },
  },
});

const entry = (slug: string): OrgNodeSpec => ({
  id: `entry:trigger:${slug}`,
  type: "entry",
  data: {
    kind: "trigger",
    agentSlug: slug,
    agentName: slug,
    count: 1,
    paused: 0,
    names: [],
  },
});

const system = (ref: string): OrgNodeSpec => ({
  id: `plugin:${ref}`,
  type: "system",
  data: {
    type: "plugin",
    ref,
    name: ref,
    pluginKind: "integration",
    version: null,
    hosts: [],
    missing: false,
    disabled: false,
    agents: 1,
  },
});

const line = (source: string, target: string): CanvasEdgeSpec => ({
  id: `${source}->${target}`,
  source,
  sourceHandle: "out",
  target,
  targetHandle: "in",
  data: { kind: "grant", agentSlug: "" },
});

describe("layoutOrgChart", () => {
  it("stacks the rows from top to bottom", () => {
    const view: OrgViewGraph = {
      nodes: [entry("a"), agent("a"), system("odoo")],
      edges: [
        line("entry:trigger:a", "agent:a"),
        line("agent:a", "plugin:odoo"),
      ],
    };
    const { positions, rows, frames } = layoutOrgChart(view);
    expect(frames).toEqual([]);
    expect(rows.entries).toBe(0);
    expect(positions.get("agent:a")?.y).toBe(72 + ROW_GAP);
    expect(positions.get("plugin:odoo")?.y).toBe(
      72 + ROW_GAP + ORG_AGENT_HEIGHT + ROW_GAP,
    );
    // Each card stands right above or below what it links to.
    expect(positions.get("entry:trigger:a")?.x).toBe(0);
    expect(positions.get("plugin:odoo")?.x).toBe(0);
  });

  it("puts a card under the mean of its agents and never overlaps", () => {
    const view: OrgViewGraph = {
      nodes: [agent("a"), agent("b"), system("x"), system("y")],
      edges: [
        line("agent:a", "plugin:x"),
        line("agent:b", "plugin:x"),
        line("agent:b", "plugin:y"),
      ],
    };
    const { positions } = layoutOrgChart(view);
    const b = positions.get("agent:b")?.x ?? NaN;
    expect(b).toBe(CARD_WIDTH + AGENT_GAP);
    const x = positions.get("plugin:x")?.x ?? NaN;
    expect(x).toBe((0 + b) / 2);
    const y = positions.get("plugin:y")?.x ?? NaN;
    expect(y).toBeGreaterThanOrEqual(x + CARD_WIDTH + CARD_GAP);
  });

  it("frames areas and wraps a full one", () => {
    const sales = Array.from({ length: AREA_WRAP + 1 }, (_, i) =>
      agent(`s${String(i)}`, "Vertrieb"),
    );
    const view: OrgViewGraph = {
      nodes: [...sales, agent("loose")],
      edges: [],
    };
    const { frames, positions } = layoutOrgChart(view);
    expect(frames.map((frame) => [frame.name, frame.count])).toEqual([
      ["Vertrieb", AREA_WRAP + 1],
      [null, 1],
    ]);
    const [first] = frames;
    expect(positions.get("agent:s0")).toEqual({
      x: AREA_PAD,
      y: AREA_HEAD + AREA_PAD,
    });
    // The fifth agent starts a second line inside the frame.
    expect(positions.get(`agent:s${String(AREA_WRAP)}`)?.x).toBe(AREA_PAD);
    expect(first?.height).toBeGreaterThan(2 * ORG_AGENT_HEIGHT);
  });

  it("is deterministic", () => {
    const view: OrgViewGraph = {
      nodes: [agent("a"), agent("b"), system("x")],
      edges: [line("agent:b", "plugin:x")],
    };
    expect(layoutOrgChart(view)).toEqual(layoutOrgChart(view));
  });
});
