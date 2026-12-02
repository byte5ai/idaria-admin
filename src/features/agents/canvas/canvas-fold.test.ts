import { describe, expect, it } from "vitest";

import type { ExecutionOverviewDto } from "@/lib/core/agents";

import { activeEdgeIds, activitiesOf, busyAgentsOf } from "./canvas-activity";
import {
  allFolds,
  externalName,
  externalUrl,
  foldCanvas,
  layoutFolded,
  NO_FOLDS_OPEN,
  stackNodeId,
  UNLINKED,
} from "./canvas-fold";
import type {
  CanvasEdgeSpec,
  CanvasGraph,
  CanvasNodeSpec,
} from "./canvas-model";

const agent = (slug: string): CanvasNodeSpec => ({
  id: `agent:${slug}`,
  type: "agent",
  data: {
    slug,
    name: slug.toUpperCase(),
    enabled: true,
    facilitator: false,
    isDefault: false,
    model: null,
    systems: null,
    broad: false,
  },
});

const system = (ref: string, hosts: string[] = []): CanvasNodeSpec => ({
  id: `plugin:${ref}`,
  type: "system",
  data: {
    type: "plugin",
    ref,
    name: ref,
    pluginKind: "integration",
    version: "1.0.0",
    hosts,
    missing: false,
    disabled: false,
    agents: 0,
  },
});

const channel = (type: string): CanvasNodeSpec => ({
  id: `channel:${type}`,
  type: "channel",
  data: { channelType: type, pluginId: null, conversations: [] },
});

const grant = (slug: string, ref: string): CanvasEdgeSpec => ({
  id: `grant:${slug}:${ref}`,
  source: `agent:${slug}`,
  sourceHandle: "out",
  target: `plugin:${ref}`,
  targetHandle: "in",
  data: { kind: "grant", agentSlug: slug, systemRef: ref, enabled: true },
});

const routing = (type: string, slug: string): CanvasEdgeSpec => ({
  id: `routing:${type}:${slug}`,
  source: `channel:${type}`,
  sourceHandle: "head",
  target: `agent:${slug}`,
  targetHandle: "in",
  data: { kind: "routing", agentSlug: slug, channelType: type },
});

const graph: CanvasGraph = {
  nodes: [
    channel("teams"),
    channel("telegram"),
    agent("a"),
    agent("b"),
    system("odoo", ["byte5.odoo.com"]),
    system("jira", ["*.atlassian.net"]),
    system("loose"),
  ],
  edges: [
    routing("teams", "a"),
    grant("a", "odoo"),
    grant("a", "jira"),
    grant("b", "odoo"),
  ],
};

const ids = (nodes: readonly { id: string }[]) => nodes.map((node) => node.id);

describe("foldCanvas", () => {
  it("folds every agent's channels and systems into one stack each", () => {
    const view = foldCanvas(graph, NO_FOLDS_OPEN);
    expect(ids(view.nodes)).toEqual([
      stackNodeId("channels", "a"),
      stackNodeId("channels", UNLINKED),
      "agent:a",
      "agent:b",
      stackNodeId("systems", "a"),
      stackNodeId("systems", "b"),
      stackNodeId("systems", UNLINKED),
    ]);
    expect(ids(view.edges)).toEqual([
      "stack:channels:a",
      "stack:systems:a",
      "stack:systems:b",
    ]);
    const stack = view.nodes.find(
      (node) => node.id === stackNodeId("systems", "a"),
    );
    expect(stack?.type === "stack" && stack.data).toMatchObject({
      count: 2,
      open: false,
      agentName: "A",
      names: ["odoo", "jira"],
    });
  });

  it("opens one agent's systems and leaves the other agent's lines folded", () => {
    const view = foldCanvas(graph, {
      channels: new Set(),
      systems: new Set(["a"]),
    });
    expect(ids(view.nodes)).toContain("plugin:odoo");
    expect(ids(view.nodes)).toContain("plugin:jira");
    expect(ids(view.nodes)).not.toContain("plugin:loose");
    // b shares odoo, but its group is closed: its line stays in its stack.
    expect(ids(view.edges)).toContain("grant:a:odoo");
    expect(ids(view.edges)).not.toContain("grant:b:odoo");
    expect(ids(view.edges)).toContain("stack:systems:b");
    expect(ids(view.edges)).not.toContain("stack:systems:a");
  });

  it("derives what a visible system reaches outside", () => {
    const view = foldCanvas(graph, allFolds(graph));
    const externals = view.nodes.filter((node) => node.type === "external");
    expect(externals.map((node) => node.data)).toEqual([
      {
        host: "byte5.odoo.com",
        name: "Odoo",
        url: "https://byte5.odoo.com",
        via: ["odoo"],
      },
      { host: "*.atlassian.net", name: "Atlassian", url: null, via: ["jira"] },
    ]);
    // A shared card is drawn once.
    expect(ids(view.nodes).filter((id) => id === "plugin:odoo")).toHaveLength(
      1,
    );
    expect(foldCanvas(graph, NO_FOLDS_OPEN).nodes).not.toContainEqual(
      expect.objectContaining({ type: "external" }),
    );
  });
});

describe("externalName", () => {
  it("reads the name from the registrable domain", () => {
    expect(externalName("www.googleapis.com")).toBe("Googleapis");
    expect(externalName("api.search.brave.com")).toBe("Brave");
    expect(externalName("intranet.example.co.uk")).toBe("Example");
    expect(externalName("localhost:8080")).toBe("localhost");
    expect(externalName("10.0.0.5")).toBe("10.0.0.5");
  });

  it("gives a pattern no address", () => {
    expect(externalUrl("*.atlassian.net")).toBeNull();
    expect(externalUrl("mcp.linear.app")).toBe("https://mcp.linear.app");
  });
});

describe("layoutFolded", () => {
  it("stands a stack beside its agent", () => {
    const view = foldCanvas(graph, NO_FOLDS_OPEN);
    const layout = layoutFolded(view.nodes);
    const a = layout.get("agent:a");
    const b = layout.get("agent:b");
    const stackB = layout.get(stackNodeId("systems", "b"));
    expect(a?.y).toBe(0);
    expect(stackB?.y).toBe((b?.y ?? 0) + 6);
    expect(layout.get(stackNodeId("channels", "a"))?.x).toBe(0);
  });
});

describe("activity", () => {
  const execution = {
    kill_switches: [],
    scopes: [
      { id: "s1", agent_slug: "a", process_id: "p1", stopped: false },
      { id: "s2", agent_slug: "b", process_id: "p2", stopped: true },
    ],
    discussions: [],
    discussions_failed: false,
    reservations: [
      {
        id: "r1",
        channel_type: "teams",
        conversation_id: "19:x",
        process_id: "p1",
        agent_slug: "a",
      },
    ],
  } as unknown as ExecutionOverviewDto;

  it("reads what runs and lights the line it travels", () => {
    const activities = activitiesOf(execution, [
      { id: "r", agentSlug: "b", channel: "telegram" },
    ]);
    expect(activities.map((entry) => entry.id)).toEqual([
      "process:s1",
      "routine:r",
    ]);
    expect([...busyAgentsOf(activities)]).toEqual(["a", "b"]);
    const folded = foldCanvas(graph, NO_FOLDS_OPEN);
    expect([...activeEdgeIds(folded.edges, activities)]).toEqual([
      "stack:channels:a",
    ]);
    const open = foldCanvas(graph, allFolds(graph));
    expect([...activeEdgeIds(open.edges, activities)]).toEqual([
      "routing:teams:a",
    ]);
  });
});
