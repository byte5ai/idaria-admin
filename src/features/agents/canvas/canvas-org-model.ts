import type { RoutineDto } from "@/lib/core/api";
import type { TriggerDto } from "@/lib/core/triggers";

import {
  allFolds,
  type CanvasViewGraph,
  foldCanvas,
  type ViewNodeSpec,
} from "./canvas-fold";
import {
  AGENT_IN,
  type AgentData,
  agentNodeId,
  type CanvasEdgeSpec,
  type CanvasGraph,
  CHANNEL_HEAD,
  channelNodeId,
  CONSULT_IN,
  CONSULT_OUT,
} from "./canvas-model";
import type { TeamRelation } from "./canvas-team-api";

/**
 * The org chart of the workforce: what reaches the agents on top, the agents
 * in the middle (filed by area), what they reach below. Agents are peers
 * (ADRs 0012, 0013): no line between two agents means „reports to“. One says
 * „may ask“ (a consultation grant), the other „team“ (lead → member), which
 * orders the workforce and gives no instructions.
 */

export type EntryKind = "trigger" | "routine";

/** Handle a trigger or routine card starts its line from. */
export const ENTRY_OUT = "entry-out";

export type EntryData = {
  kind: EntryKind;
  agentSlug: string;
  agentName: string;
  count: number;
  /** How many of them are paused. */
  paused: number;
  /** The first purposes or routine names, for the card. */
  names: string[];
};

export type EntryNodeSpec = { id: string; type: "entry"; data: EntryData };
export type OrgNodeSpec = ViewNodeSpec | EntryNodeSpec;

export type OrgViewGraph = {
  nodes: OrgNodeSpec[];
  edges: CanvasEdgeSpec[];
  /** Ids of cards and lines taken back while another agent is in focus. */
  muted?: ReadonlySet<string>;
};

export type OrgSources = {
  /** `undefined` = the source failed or has not answered. */
  triggers: readonly TriggerDto[] | undefined;
  routines: readonly RoutineDto[] | undefined;
  teams?: readonly TeamRelation[] | undefined;
};

/** Names an entry card shows before „+n“. */
export const ENTRY_PREVIEW = 2;

export const entryNodeId = (kind: EntryKind, slug: string) =>
  `entry:${kind}:${slug}`;

const NO_SOURCES: OrgSources = { triggers: undefined, routines: undefined };

type Entry = { slug: string; name: string; paused: boolean };

function entriesOf(sources: OrgSources): Record<EntryKind, Entry[]> {
  return {
    trigger: (sources.triggers ?? []).map((trigger) => ({
      slug: trigger.agent,
      name: trigger.purpose || trigger.event || trigger.kind,
      paused: trigger.state === "paused",
    })),
    routine: (sources.routines ?? []).flatMap((routine) =>
      routine.agentSlug
        ? [
            {
              slug: routine.agentSlug,
              name: routine.name,
              paused: routine.status === "paused",
            },
          ]
        : [],
    ),
  };
}

function entryNodes(
  agents: readonly AgentData[],
  sources: OrgSources,
): EntryNodeSpec[] {
  const all = entriesOf(sources);
  return (["trigger", "routine"] as const).flatMap((kind) =>
    agents.flatMap((agent) => {
      const own = all[kind].filter((entry) => entry.slug === agent.slug);
      if (own.length === 0) return [];
      return [
        {
          id: entryNodeId(kind, agent.slug),
          type: "entry" as const,
          data: {
            kind,
            agentSlug: agent.slug,
            agentName: agent.name,
            count: own.length,
            paused: own.filter((entry) => entry.paused).length,
            names: own.slice(0, ENTRY_PREVIEW).map((entry) => entry.name),
          },
        },
      ];
    }),
  );
}

function entryEdges(entries: readonly EntryNodeSpec[]): CanvasEdgeSpec[] {
  return entries.map((node) => ({
    id: `entry:${node.data.kind}:${node.data.agentSlug}`,
    source: node.id,
    sourceHandle: ENTRY_OUT,
    target: agentNodeId(node.data.agentSlug),
    targetHandle: AGENT_IN,
    data: {
      kind: "entry" as const,
      agentSlug: node.data.agentSlug,
      entryKind: node.data.kind,
    },
  }));
}

/** A line from every lead to each member of its team, both on the canvas. */
function teamEdges(
  agents: readonly AgentData[],
  teams: readonly TeamRelation[],
): CanvasEdgeSpec[] {
  const slugs = new Set(agents.map((agent) => agent.slug));
  return teams
    .filter(({ lead, member }) => slugs.has(lead) && slugs.has(member))
    .map(({ lead, member }) => ({
      id: `team:${lead}:${member}`,
      source: agentNodeId(lead),
      sourceHandle: CONSULT_OUT,
      target: agentNodeId(member),
      targetHandle: CONSULT_IN,
      data: { kind: "team" as const, agentSlug: lead, toSlug: member },
    }));
}

/**
 * A line for every channel an agent may answer in, when its availability
 * names channels. „Every channel“ draws no line (the card says it), and a
 * channel that already routes or binds to the agent needs no second one.
 */
function accessEdges(view: CanvasViewGraph): CanvasEdgeSpec[] {
  const channels = new Set(
    view.nodes.flatMap((node) =>
      node.type === "channel" ? [node.data.channelType] : [],
    ),
  );
  const linked = new Set(
    view.edges.flatMap((edge) =>
      (edge.data.kind === "binding" || edge.data.kind === "routing") &&
      edge.data.channelType
        ? [`${edge.data.channelType}\n${edge.data.agentSlug}`]
        : [],
    ),
  );
  return view.nodes.flatMap((node) => {
    if (node.type !== "agent") return [];
    const { slug, access } = node.data;
    return (access.channels ?? [])
      .filter((type) => channels.has(type) && !linked.has(`${type}\n${slug}`))
      .map((type) => ({
        id: `access:${type}:${slug}`,
        source: channelNodeId(type),
        sourceHandle: CHANNEL_HEAD,
        target: agentNodeId(slug),
        targetHandle: AGENT_IN,
        data: { kind: "access" as const, agentSlug: slug, channelType: type },
      }));
  });
}

/**
 * The org chart as it is drawn. Channels stand open on top (they are shared
 * by many agents, a stack per agent would hide that); systems fold per agent
 * like in the connections view. `systemFolds` names the agents whose systems
 * stand open.
 */
export function buildOrgView(
  graph: CanvasGraph,
  systemFolds: ReadonlySet<string>,
  revealed: ReadonlySet<string>,
  sources: OrgSources = NO_SOURCES,
): OrgViewGraph {
  const folded = foldCanvas(
    graph,
    { channels: allFolds(graph).channels, systems: systemFolds },
    revealed,
  );
  const view: CanvasViewGraph = {
    nodes: folded.nodes.filter(
      (node) => !(node.type === "stack" && node.data.side === "channels"),
    ),
    edges: folded.edges.filter(
      (edge) =>
        !(edge.data.kind === "stack" && edge.data.stackSide === "channels"),
    ),
  };
  const agents = view.nodes.flatMap((node) =>
    node.type === "agent" ? [node.data] : [],
  );
  const entries = entryNodes(agents, sources);
  return {
    nodes: [...entries, ...view.nodes],
    edges: [
      ...view.edges,
      ...accessEdges(view),
      ...entryEdges(entries),
      ...teamEdges(agents, sources.teams ?? []),
    ],
  };
}

/** How the agents are grouped into frames. */
export type Grouping = "area" | "archetype" | "none";

export type AgentGroup = {
  key: string;
  grouping: Grouping;
  /** The area's name; `null` = „no area“ or an archetype group. */
  name: string | null;
  agents: AgentData[];
};

/** Group key of the agents filed under no area. */
export const NO_AREA = "";

function compareText(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: "base" });
}

/** Within a group: the default first, then the enabled ones, then by name. */
function byStanding(a: AgentData, b: AgentData): number {
  return (
    Number(b.isDefault) - Number(a.isDefault) ||
    Number(b.enabled) - Number(a.enabled) ||
    compareText(a.name, b.name) ||
    compareText(a.slug, b.slug)
  );
}

/**
 * The frames of the agents' row. By area as soon as one agent has an area
 * (agents without one go last, together); otherwise by archetype when both
 * standard agents and facilitators exist; otherwise one row without frames.
 */
export function groupAgents(agents: readonly AgentData[]): AgentGroup[] {
  if (agents.length === 0) return [];
  if (agents.some((agent) => agent.area !== null)) {
    const names = [
      ...new Set(agents.flatMap((agent) => (agent.area ? [agent.area] : []))),
    ].sort(compareText);
    const groups: AgentGroup[] = names.map((name) => ({
      key: name,
      grouping: "area",
      name,
      agents: agents.filter((agent) => agent.area === name).sort(byStanding),
    }));
    const loose = agents.filter((agent) => agent.area === null);
    if (loose.length > 0) {
      groups.push({
        key: NO_AREA,
        grouping: "area",
        name: null,
        agents: [...loose].sort(byStanding),
      });
    }
    return groups;
  }
  const facilitators = agents.filter((agent) => agent.facilitator);
  const standard = agents.filter((agent) => !agent.facilitator);
  if (facilitators.length > 0 && standard.length > 0) {
    return [
      {
        key: "standard",
        grouping: "archetype",
        name: null,
        agents: [...standard].sort(byStanding),
      },
      {
        key: "facilitator",
        grouping: "archetype",
        name: null,
        agents: [...facilitators].sort(byStanding),
      },
    ];
  }
  return [
    {
      key: NO_AREA,
      grouping: "none",
      name: null,
      agents: [...agents].sort(byStanding),
    },
  ];
}
