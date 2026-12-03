import { describe, expect, it } from "vitest";

import type { OperatorAgentDto } from "@/lib/core/agents";
import type { RoutineDto } from "@/lib/core/api";
import type { OperatorChannelDto } from "@/lib/core/channels";
import type { TriggerDto } from "@/lib/core/triggers";

import { activeEdgeIds, type CanvasActivity } from "./canvas-activity";
import {
  accessOf,
  AGENT_IN,
  agentNodeId,
  areaOf,
  buildCanvasGraph,
  type CanvasSources,
  CHANNEL_HEAD,
  channelNodeId,
  classifyConnection,
} from "./canvas-model";
import {
  buildOrgView,
  entryNodeId,
  groupAgents,
  NO_AREA,
} from "./canvas-org-model";

function agent(slug: string, patch: Record<string, unknown> = {}) {
  return {
    id: `id-${slug}`,
    slug,
    name: slug.toUpperCase(),
    description: null,
    privacy_profile: "default",
    status: "enabled",
    created_at: "",
    updated_at: "",
    active: true,
    memory_scope: [],
    plugins: [],
    bindings: [],
    ...patch,
  } as OperatorAgentDto;
}

function conversation(
  key: string,
  patch: Partial<OperatorChannelDto> = {},
): OperatorChannelDto {
  return {
    channel_type: "teams",
    channel_key: key,
    label: key,
    origin_plugin_id: "@idaria/channel-teams",
    bound_agent_slug: null,
    bound_agent_status: null,
    bound_agent_name: null,
    stale: false,
    ...patch,
  };
}

function sources(patch: Partial<CanvasSources> = {}): CanvasSources {
  return {
    agents: [],
    defaultAgentId: null,
    channels: { channels: [], directory_types: [] } as never,
    catalog: [],
    mcpServers: [],
    consultations: [],
    ...patch,
  };
}

const trigger = (agentSlug: string, patch: Partial<TriggerDto> = {}) =>
  ({
    id: `t-${agentSlug}`,
    agent: agentSlug,
    agentId: `id-${agentSlug}`,
    kind: "on_event",
    origin: "agent",
    purpose: "Neue Rechnung",
    state: "active",
    ...patch,
  }) as TriggerDto;

const routine = (agentSlug: string | null, patch: Partial<RoutineDto> = {}) =>
  ({
    id: `r-${agentSlug ?? "none"}`,
    name: "Montag",
    status: "active",
    agentSlug,
    ...patch,
  }) as RoutineDto;

const NONE: ReadonlySet<string> = new Set();

describe("area and access of an agent", () => {
  it("reads the area defensively and trims it", () => {
    expect(areaOf(agent("a"))).toBeNull();
    expect(areaOf(agent("a", { area: "  Vertrieb " }))).toBe("Vertrieb");
    expect(areaOf(agent("a", { area: "  " }))).toBeNull();
    expect(areaOf(agent("a", { area: 4 }))).toBeNull();
  });

  it("says who may use an agent", () => {
    expect(accessOf(agent("a")).who).toBeNull();
    expect(
      accessOf(
        agent("a", {
          availability: { everyone: true, channels: null, principals: [] },
        }),
      ),
    ).toEqual({ who: "everyone", named: 0, channels: null });
    expect(
      accessOf(
        agent("a", {
          availability: {
            everyone: false,
            channels: ["teams"],
            principals: ["role:hr", "user:1"],
          },
        }),
      ),
    ).toEqual({ who: "named", named: 2, channels: ["teams"] });
    expect(
      accessOf(
        agent("a", {
          availability: { everyone: false, channels: null, principals: [] },
        }),
      ).who,
    ).toBe("nobody");
    expect(
      accessOf(
        agent("a", {
          availability: { everyone: true, channels: [], principals: [] },
        }),
      ).who,
    ).toBe("nobody");
  });
});

describe("buildOrgView", () => {
  it("draws every channel open and no channel stacks", () => {
    const graph = buildCanvasGraph(
      sources({
        agents: [agent("mira")],
        channels: {
          channels: [conversation("c1", { bound_agent_slug: "mira" })],
          directory_types: [],
        } as never,
      }),
    );
    const view = buildOrgView(graph, NONE, NONE);
    expect(view.nodes.some((node) => node.id === channelNodeId("teams"))).toBe(
      true,
    );
    expect(
      view.nodes.some(
        (node) => node.type === "stack" && node.data.side === "channels",
      ),
    ).toBe(false);
    expect(view.edges.some((edge) => edge.data.kind === "binding")).toBe(true);
  });

  it("draws „may use“ only for named channels not already linked", () => {
    const graph = buildCanvasGraph(
      sources({
        agents: [
          agent("mira", {
            availability: {
              everyone: true,
              channels: ["teams", "slack"],
              principals: [],
            },
          }),
          agent("jonas", {
            availability: { everyone: true, channels: null, principals: [] },
          }),
        ],
        channels: {
          channels: [
            conversation("c1", {
              channel_type: "slack",
              bound_agent_slug: "mira",
            }),
            conversation("c2"),
          ],
          directory_types: [],
        } as never,
      }),
    );
    const access = buildOrgView(graph, NONE, NONE).edges.filter(
      (edge) => edge.data.kind === "access",
    );
    expect(access).toEqual([
      {
        id: "access:teams:mira",
        source: channelNodeId("teams"),
        sourceHandle: CHANNEL_HEAD,
        target: agentNodeId("mira"),
        targetHandle: AGENT_IN,
        data: { kind: "access", agentSlug: "mira", channelType: "teams" },
      },
    ]);
  });

  it("adds one trigger and one routine card per agent", () => {
    const graph = buildCanvasGraph(
      sources({ agents: [agent("mira"), agent("jonas")] }),
    );
    const view = buildOrgView(graph, NONE, NONE, {
      triggers: [
        trigger("mira"),
        trigger("mira", {
          id: "t2",
          purpose: "",
          event: "mail",
          state: "paused",
        }),
        trigger("ghost"),
      ],
      routines: [routine("jonas"), routine(null)],
    });
    const entries = view.nodes.filter((node) => node.type === "entry");
    expect(entries.map((node) => node.id)).toEqual([
      entryNodeId("trigger", "mira"),
      entryNodeId("routine", "jonas"),
    ]);
    const mira = entries[0];
    expect(mira?.type === "entry" && mira.data).toMatchObject({
      count: 2,
      paused: 1,
      names: ["Neue Rechnung", "mail"],
    });
    expect(
      view.edges
        .filter((edge) => edge.data.kind === "entry")
        .map((edge) => [edge.source, edge.target]),
    ).toEqual([
      [entryNodeId("trigger", "mira"), agentNodeId("mira")],
      [entryNodeId("routine", "jonas"), agentNodeId("jonas")],
    ]);
  });

  it("lights the routine card while the routine runs", () => {
    const graph = buildCanvasGraph(sources({ agents: [agent("jonas")] }));
    const view = buildOrgView(graph, NONE, NONE, {
      triggers: [],
      routines: [routine("jonas")],
    });
    const running: CanvasActivity = {
      id: "routine:r-jonas",
      kind: "routine",
      agentSlug: "jonas",
      channelType: "teams",
      channelKey: null,
    };
    expect([...activeEdgeIds(view.edges, [running])]).toEqual([
      "entry:routine:jonas",
    ]);
    const triggered: CanvasActivity = {
      id: "turn:1",
      kind: "turn",
      agentSlug: "jonas",
      channelType: null,
      channelKey: null,
      origin: "trigger",
    };
    // No trigger card for jonas: nothing to light, never a guess.
    expect([...activeEdgeIds(view.edges, [triggered])]).toEqual([]);
  });
});

describe("drawing from a channel itself", () => {
  it("asks what a line from the channel's foot means", () => {
    const graph = buildCanvasGraph(
      sources({
        agents: [agent("mira")],
        channels: {
          channels: [conversation("c1")],
          directory_types: [],
        } as never,
      }),
    );
    expect(
      classifyConnection(graph, {
        source: channelNodeId("teams"),
        sourceHandle: CHANNEL_HEAD,
        target: agentNodeId("mira"),
        targetHandle: AGENT_IN,
      }),
    ).toEqual({
      ok: true,
      intent: { kind: "channel", channelType: "teams", agentSlug: "mira" },
    });
  });
});

describe("groupAgents", () => {
  const data = (slug: string, patch: Record<string, unknown> = {}) => ({
    slug,
    name: slug,
    enabled: true,
    facilitator: false,
    isDefault: false,
    model: null,
    systems: null,
    broad: false,
    area: null,
    access: { who: null, named: 0, channels: null },
    ...patch,
  });

  it("groups by area, agents without one last", () => {
    const groups = groupAgents([
      data("b", { area: "Vertrieb" }),
      data("a"),
      data("c", { area: "Service" }),
      data("d", { area: "Vertrieb", isDefault: true }),
    ] as never);
    expect(
      groups.map((group) => [group.key, group.agents.map((a) => a.slug)]),
    ).toEqual([
      ["Service", ["c"]],
      ["Vertrieb", ["d", "b"]],
      [NO_AREA, ["a"]],
    ]);
  });

  it("falls back to archetypes, or one row without frames", () => {
    expect(
      groupAgents([data("a"), data("f", { facilitator: true })] as never).map(
        (group) => group.key,
      ),
    ).toEqual(["standard", "facilitator"]);
    expect(
      groupAgents([data("b"), data("a", { enabled: false })] as never).map(
        (group) => [group.grouping, group.agents.map((a) => a.slug)],
      ),
    ).toEqual([["none", ["b", "a"]]]);
  });
});
