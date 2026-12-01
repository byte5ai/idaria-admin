"use client";

import {
  applyNodeChanges,
  type Connection,
  type EdgeChange,
  type NodeChange,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react";
import { useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";

import {
  Button,
  EmptyState,
  ErrorBlock,
  InlineNotice,
  Page,
  PageHeader,
  Skeleton,
} from "@/components/ui";
import {
  listAgentPluginCatalog,
  listOperatorAgents,
  toggleAgentPlugin,
} from "@/lib/core/agents";
import { serverErrorMessage } from "@/lib/core/api-error-message";
import {
  clearChannelBinding,
  listOperatorChannels,
  setChannelBinding,
} from "@/lib/core/channels";
import {
  type ConsultationGrantDto,
  type ConsultationGrantInput,
  deleteConsultationGrant,
  parseConsultationErrorCode,
  putConsultationGrant,
} from "@/lib/core/consultation";
import { runtimeUnavailableCause } from "@/lib/core/runtime-readiness";
import { useResource } from "@/lib/use-resource";

import { ConsultationGrantForm } from "../detail/consultation-grant-form";
import { grantTargets } from "../detail/consultation-logic";
import { useBroadReachConfirm } from "../shared/broad-reach";
import { useErrorText } from "../shared/use-error-text";
import { listCanvasMcpServers, loadCanvasConsultations } from "./canvas-api";
import { CanvasInspector, type CanvasSelection } from "./canvas-inspector";
import {
  buildCanvasGraph,
  type CanvasGraph,
  classifyConnection,
  type ConnectionRefusal,
  layoutCanvas,
  type Point,
} from "./canvas-model";
import {
  type CanvasNode,
  type CanvasView,
  CanvasViewContext,
  type HeadingColumn,
} from "./canvas-nodes";
import { readStoredPositions, writeStoredPositions } from "./canvas-positions";
import { AgentCanvas, type CanvasEdge, toFlowEdge } from "./canvas-view";

const HEADING_Y = -36;
const HEADINGS: readonly (readonly [HeadingColumn, CanvasNode["type"]])[] = [
  ["channels", "channel"],
  ["agents", "agent"],
  ["systems", "system"],
];

type ConsultationForm =
  | { kind: "new"; from: string; to: string }
  | { kind: "edit"; grant: ConsultationGrantDto }
  | null;

/**
 * The model's nodes as React Flow holds them. A node the operator moved keeps
 * its place, every other one follows the columns; what React Flow measured
 * stays on the node so a reload does not blank the canvas.
 */
function flowNodes(
  graph: CanvasGraph,
  current: readonly CanvasNode[],
  moved: ReadonlyMap<string, Point>,
  expanded: ReadonlySet<string>,
): CanvasNode[] {
  const layout = layoutCanvas(graph.nodes, expanded);
  const previous = new Map(current.map((node) => [node.id, node]));
  const placed = graph.nodes.map((spec) => {
    const before = previous.get(spec.id);
    return {
      ...before,
      id: spec.id,
      type: spec.type,
      data: spec.data,
      position: moved.get(spec.id) ?? layout.get(spec.id) ?? { x: 0, y: 0 },
    } as CanvasNode;
  });
  const headings = HEADINGS.flatMap(([column, type]) => {
    const first = graph.nodes.find((node) => node.type === type);
    const x = first ? layout.get(first.id)?.x : undefined;
    if (x === undefined) return [];
    const id = `heading:${column}`;
    return [
      {
        ...previous.get(id),
        id,
        type: "heading",
        data: { column },
        position: { x, y: HEADING_Y },
        draggable: false,
        selectable: false,
        focusable: false,
      } as CanvasNode,
    ];
  });
  return [...headings, ...placed];
}

function CanvasBoard() {
  const t = useTranslations("agent_canvas");
  const td = useTranslations("agent_detail");
  const errorText = useErrorText("error", "agent_canvas");
  const flow = useReactFlow<CanvasNode, CanvasEdge>();
  const broadReach = useBroadReachConfirm();

  const agents = useResource(() => listOperatorAgents());
  const channels = useResource(() => listOperatorChannels());
  const catalog = useResource(() => listAgentPluginCatalog());
  const servers = useResource(() => listCanvasMcpServers());
  const agentList = agents.data?.agents;
  const consultations = useResource(
    () => loadCanvasConsultations(agentList ?? []),
    [agentList],
  );

  const [moved, setMoved] = useState<ReadonlyMap<string, Point>>(() =>
    readStoredPositions(),
  );
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [selectedEdge, setSelectedEdge] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [writeError, setWriteError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<ConnectionRefusal | null>(null);
  const [form, setForm] = useState<ConsultationForm>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const graph = useMemo(
    () =>
      buildCanvasGraph({
        agents: agentList ?? [],
        defaultAgentId: agents.data?.default_agent_id ?? null,
        channels: channels.data,
        catalog: catalog.data?.items,
        mcpServers: servers.data,
        consultations: consultations.data?.grants ?? [],
      }),
    [
      agents.data,
      agentList,
      channels.data,
      catalog.data,
      servers.data,
      consultations.data,
    ],
  );

  // Derived from the graph during render: an effect would paint the old nodes once.
  const [nodes, setNodes] = useState<CanvasNode[]>([]);
  const [shown, setShown] = useState<{
    graph: CanvasGraph;
    expanded: ReadonlySet<string>;
  } | null>(null);
  if (shown?.graph !== graph || shown.expanded !== expanded) {
    setShown({ graph, expanded });
    setNodes((current) => flowNodes(graph, current, moved, expanded));
  }

  const edges = useMemo(
    () => graph.edges.map((spec) => toFlowEdge(spec, selectedEdge)),
    [graph, selectedEdge],
  );

  const onNodesChange = useCallback(
    (changes: NodeChange<CanvasNode>[]) =>
      setNodes((current) => applyNodeChanges(changes, current)),
    [],
  );

  const onEdgesChange = useCallback((changes: EdgeChange<CanvasEdge>[]) => {
    for (const change of changes) {
      if (change.type !== "select") continue;
      setSelectedEdge((current) =>
        change.selected ? change.id : current === change.id ? null : current,
      );
    }
  }, []);

  const onNodeDragStop = useCallback(
    (_event: unknown, _node: CanvasNode, dragged: CanvasNode[]) => {
      setMoved((current) => {
        const next = new Map(current);
        for (const node of dragged) next.set(node.id, node.position);
        writeStoredPositions(next);
        return next;
      });
    },
    [],
  );

  function resetLayout() {
    const none = new Map<string, Point>();
    writeStoredPositions(none);
    setMoved(none);
    setNodes((current) => flowNodes(graph, current, none, expanded));
    // After the nodes moved: fit what is there now.
    requestAnimationFrame(
      () => void flow.fitView({ padding: 0.12, maxZoom: 1 }),
    );
  }

  async function reloadAll() {
    await Promise.all([
      agents.reload(),
      channels.reload(),
      catalog.reload(),
      servers.reload(),
    ]);
  }

  /** One write at a time; everything is re-read after it. */
  async function run(op: () => Promise<unknown>) {
    setBusy(true);
    setWriteError(null);
    setRefusal(null);
    await op().catch((cause: unknown) => setWriteError(errorText(cause)));
    await reloadAll();
    setBusy(false);
  }

  const agentName = (slug: string) =>
    agentList?.find((agent) => agent.slug === slug)?.name ?? slug;

  function setGrant(agentSlug: string, pluginId: string, enabled: boolean) {
    void run(() =>
      broadReach.guard(agentName(agentSlug), (confirm) =>
        toggleAgentPlugin(agentSlug, pluginId, enabled, {
          confirmBroadReach: confirm,
        }),
      ),
    );
  }

  function onConnect(connection: Connection) {
    const verdict = classifyConnection(graph, connection);
    if (!verdict.ok) {
      setRefusal(verdict.reason);
      return;
    }
    const { intent } = verdict;
    if (intent.kind === "bind") {
      void run(() =>
        setChannelBinding(
          intent.channelType,
          intent.channelKey,
          intent.agentSlug,
        ),
      );
    } else if (intent.kind === "grant") {
      setGrant(intent.agentSlug, intent.pluginId, true);
    } else {
      setRefusal(null);
      setFormError(null);
      setForm({ kind: "new", from: intent.from, to: intent.to });
    }
  }

  function consultationErrorText(cause: unknown): string {
    const code = parseConsultationErrorCode(cause);
    if (code !== null) return td(`consultation.error.${code}`);
    return td("consultation.error.unknown", {
      detail:
        serverErrorMessage(cause) ??
        (cause instanceof Error ? cause.message : String(cause)),
    });
  }

  async function saveConsultation(
    from: string,
    to: string,
    input: ConsultationGrantInput,
  ) {
    setFormError(null);
    await putConsultationGrant(from, to, input)
      .then(async () => {
        setForm(null);
        await consultations.reload();
      })
      .catch((cause: unknown) => setFormError(consultationErrorText(cause)));
  }

  const selectedNode = nodes.find((node) => node.selected);
  const selection: CanvasSelection = useMemo(() => {
    const edge = graph.edges.find((spec) => spec.id === selectedEdge);
    if (edge) return { kind: "edge", edge };
    const node = graph.nodes.find((spec) => spec.id === selectedNode?.id);
    return node ? { kind: "node", node } : null;
  }, [graph, selectedEdge, selectedNode?.id]);

  const view: CanvasView = useMemo(
    () => ({
      expanded,
      locked: busy,
      toggleExpanded: (nodeId) =>
        setExpanded((current) => {
          const next = new Set(current);
          if (!next.delete(nodeId)) next.add(nodeId);
          return next;
        }),
    }),
    [expanded, busy],
  );

  const formFrom = form
    ? form.kind === "new"
      ? form.from
      : form.grant.from
    : null;
  const formSelf = agentList?.find((agent) => agent.slug === formFrom);

  // Drawn once every source has answered or failed: cards do not jump in.
  const settled = [channels, catalog, servers].every(
    (source) => source.data !== undefined || source.error !== undefined,
  );
  const awaitingRuntime =
    agents.error !== undefined &&
    runtimeUnavailableCause(agents.error) !== null;
  const degraded = [
    channels.error !== undefined ? t("source.channels") : null,
    catalog.error !== undefined ? t("source.plugins") : null,
    servers.error !== undefined ? t("source.mcp") : null,
    (consultations.data?.failed.length ?? 0) > 0 ||
    consultations.error !== undefined
      ? t("source.consultations")
      : null,
  ].filter((entry): entry is string => entry !== null);

  const count = (type: CanvasNode["type"]) =>
    graph.nodes.filter((node) => node.type === type).length;
  const situation =
    agentList && agents.error === undefined
      ? {
          context: t("situation.count", {
            agents: count("agent"),
            channels: count("channel"),
            systems: count("system"),
          }),
        }
      : undefined;

  return (
    <Page>
      <PageHeader
        title={t("page.title")}
        breadcrumbs={[
          { label: t("page.agents") },
          { label: t("page.title"), href: "/agents/canvas" },
        ]}
        situation={situation}
        description={t("page.description")}
        actions={
          <>
            <Button variant="ghost" icon="undo" onClick={resetLayout}>
              {t("button.reset_layout")}
            </Button>
            <Button
              variant="ghost"
              icon="refresh"
              disabled={busy}
              onClick={() => void reloadAll()}
            >
              {t("button.reload")}
            </Button>
          </>
        }
      />
      {writeError && <ErrorBlock what={writeError} />}
      {refusal && (
        <InlineNotice
          tone="info"
          title={t(`refusal.${refusal}`)}
          onDismiss={() => setRefusal(null)}
        />
      )}
      {degraded.length > 0 && (
        <InlineNotice tone="warn" title={t("source.degraded_title")}>
          {t("source.degraded_body", { sources: degraded.join(", ") })}
        </InlineNotice>
      )}
      {awaitingRuntime ? (
        <InlineNotice tone="info" title={t("page.awaiting_runtime")} />
      ) : agents.error !== undefined && !agentList ? (
        <ErrorBlock
          title={t("page.load_error")}
          error={agents.error}
          onRetry={() => void reloadAll()}
        />
      ) : !agentList || !settled ? (
        <Skeleton height={520} />
      ) : graph.nodes.length === 0 ? (
        <EmptyState
          message={t("page.empty_heading")}
          hint={t("page.empty_hint")}
          action={
            <Button href="/agents/orchestrators" icon="arrow-right">
              {t("inspector.open_agents")}
            </Button>
          }
        />
      ) : (
        <div className="grid items-start gap-16 min-[1100px]:grid-cols-[minmax(0,1fr)_340px]">
          <CanvasViewContext.Provider value={view}>
            <AgentCanvas
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onNodeDragStop={onNodeDragStop}
              onConnect={onConnect}
              nodesConnectable={!busy}
              aria-label={t("page.canvas_label")}
            />
          </CanvasViewContext.Provider>
          <CanvasInspector
            selection={selection}
            lookup={{
              graph,
              agents: agentList,
              consultations: consultations.data?.grants ?? [],
            }}
            actions={{
              busy,
              unbind: (channelType, channelKey) =>
                void run(() => clearChannelBinding(channelType, channelKey)),
              setGrant,
              editConsultation: (grant) => {
                setFormError(null);
                setForm({ kind: "edit", grant });
              },
              revokeConsultation: (from, to) =>
                deleteConsultationGrant(from, to).then(() =>
                  consultations.reload(),
                ),
            }}
          />
        </div>
      )}
      {form && formSelf && agentList && (
        <ConsultationGrantForm
          self={formSelf}
          key={form.kind === "edit" ? form.grant.to : form.to}
          targets={
            form.kind === "edit"
              ? agentList.filter((agent) => agent.slug === form.grant.to)
              : grantTargets(agentList, formSelf.slug, [])
          }
          editing={form.kind === "edit" ? form.grant : null}
          initialTo={form.kind === "new" ? form.to : undefined}
          error={formError}
          onSubmit={(to, input) => saveConsultation(formSelf.slug, to, input)}
          onClose={() => setForm(null)}
        />
      )}
      {broadReach.dialog}
    </Page>
  );
}

/** Agents, the channels that reach them and the systems they reach, as one drawing. */
export function CanvasScreen() {
  return (
    <ReactFlowProvider>
      <CanvasBoard />
    </ReactFlowProvider>
  );
}
