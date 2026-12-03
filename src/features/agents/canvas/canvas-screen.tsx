"use client";

import {
  type Connection,
  type EdgeChangeset,
  type NodeChangeset,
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
  TextLink,
} from "@/components/ui";
import { AddServerModal } from "@/features/mcp/add-server-modal";
import { useChatActivation } from "@/features/workbench/chat-runtime";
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
import { CreateOrchestratorModal } from "../orchestrators/create-orchestrator-modal";
import { useBroadReachConfirm } from "../shared/broad-reach";
import { useErrorText } from "../shared/use-error-text";
import {
  activeEdgeIds,
  busyAgentsOf,
  revealedEdgeIds,
} from "./canvas-activity";
import { listCanvasMcpServers, loadCanvasConsultations } from "./canvas-api";
import { type BindPrefill, CanvasBindModal } from "./canvas-bind-modal";
import { chatActivities, type RunningChat } from "./canvas-chat-activity";
import { CanvasChatDock, DOCK_GAP, DOCK_HEIGHT } from "./canvas-chat-dock";
import {
  channelTypesOf,
  grantablePlugins,
  linkableAgents,
} from "./canvas-dialogs";
import {
  allFolds,
  type CanvasFolds,
  type CanvasViewGraph,
  countExternals,
  countInternalSystems,
  EXTERNAL_X,
  foldCanvas,
  layoutFolded,
  NO_FOLDS_OPEN,
  withoutInternalSystems,
} from "./canvas-fold";
import { CanvasInspector, type CanvasSelection } from "./canvas-inspector";
import {
  buildCanvasGraph,
  classifyConnection,
  COLUMN_X,
  type ConnectionRefusal,
  type Point,
} from "./canvas-model";
import {
  type CanvasNode,
  type CanvasView,
  CanvasViewContext,
  type HeadingColumn,
} from "./canvas-nodes";
import { readStoredPositions, writeStoredPositions } from "./canvas-positions";
import {
  AgentSettingsModal,
  ChannelSettingsModal,
  SystemSettingsModal,
} from "./canvas-settings";
import { CanvasSystemModal, type SystemPrefill } from "./canvas-system-modal";
import {
  ActiveEdgesContext,
  AgentCanvas,
  type CanvasEdge,
  FIT_VIEW_PADDING,
  toFlowEdge,
} from "./canvas-view";
import { useCanvasActivity } from "./use-canvas-activity";

const HEADING_Y = -40;
const HEADINGS: readonly (readonly [HeadingColumn, number])[] = [
  ["channels", COLUMN_X.channel],
  ["agents", COLUMN_X.agent],
  ["systems", COLUMN_X.system],
  ["externals", EXTERNAL_X],
];

/** What the operator adds or links through a dialog instead of a line. */
type Dialog =
  | { kind: "agent" }
  | { kind: "bind"; prefill: BindPrefill }
  | { kind: "system"; prefill: SystemPrefill }
  | { kind: "server" }
  | { kind: "settings"; nodeId: string }
  | null;

/** What a dialog just created, with the way to it. */
type Created = { kind: "agent" | "server"; name: string; href: string } | null;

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
  graph: CanvasViewGraph,
  current: readonly CanvasNode[],
  moved: ReadonlyMap<string, Point>,
  expanded: ReadonlySet<string>,
): CanvasNode[] {
  const layout = layoutFolded(graph.nodes, expanded);
  const previous = new Map(current.map((node) => [node.id, node]));
  const placed = graph.nodes.map((spec) => {
    const before = previous.get(spec.id);
    return {
      ...before,
      id: spec.id,
      type: spec.type,
      data: spec.data,
      position: moved.get(spec.id) ?? layout.get(spec.id) ?? { x: 0, y: 0 },
      // A stack is a switch and what a system reaches is read-only.
      ...(spec.type === "stack" || spec.type === "external"
        ? { selectable: false, focusable: false }
        : {}),
      ...(spec.type === "stack" ? { draggable: false } : {}),
    } as CanvasNode;
  });
  // Every column has its heading, also an empty one: it carries „add“.
  // The fourth column only stands while something is in it.
  const hasExternals = graph.nodes.some((node) => node.type === "external");
  const headings = HEADINGS.filter(
    ([column]) => column !== "externals" || hasExternals,
  ).map(([column, x]) => {
    const id = `heading:${column}`;
    return {
      ...previous.get(id),
      id,
      type: "heading",
      data: { column },
      position: { x, y: HEADING_Y },
      draggable: false,
      selectable: false,
      focusable: false,
    } as CanvasNode;
  });
  return [...headings, ...placed];
}

function CanvasBoard() {
  const t = useTranslations("agent_canvas");
  const td = useTranslations("agent_detail");
  const errorText = useErrorText("error", "agent_canvas");
  const flow = useReactFlow<CanvasNode, CanvasEdge>();
  const polled = useCanvasActivity();
  const { activate: startChat } = useChatActivation();
  // Test chats docked under the canvas, by orchestrator, in opening order.
  const [docked, setDocked] = useState<readonly string[]>([]);
  const [dockFolded, setDockFolded] = useState(false);
  const [chatting, setChatting] = useState<readonly RunningChat[]>([]);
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
  const [dialog, setDialog] = useState<Dialog>(null);
  const [created, setCreated] = useState<Created>(null);
  const [folds, setFolds] = useState<CanvasFolds>(NO_FOLDS_OPEN);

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

  // Systems that reach no third-party system are built-in tools: left out
  // of the picture until somebody asks for all of them.
  const [allSystems, setAllSystems] = useState(false);
  const pictured = useMemo(
    () => (allSystems ? graph : withoutInternalSystems(graph)),
    [graph, allSystems],
  );
  const internalSystems = useMemo(() => countInternalSystems(graph), [graph]);

  // What the instance reports, and the test chats of this page: their
  // stream is known here before any poll could tell.
  const activity = useMemo(
    () => ({
      ...polled,
      activities: [
        ...polled.activities,
        ...chatActivities(chatting, polled.activities),
      ],
    }),
    [polled, chatting],
  );
  // A system whose tool is being called comes out of its folded stack and
  // goes back in when the turn is over. Keyed by content: a poll that
  // reports the same lines must not redraw the canvas.
  const revealKey = useMemo(
    () =>
      [...revealedEdgeIds(pictured.edges, activity.activities)]
        .sort()
        .join("\n"),
    [pictured, activity.activities],
  );
  const revealed = useMemo(
    () => new Set(revealKey === "" ? [] : revealKey.split("\n")),
    [revealKey],
  );

  // Derived from the graph during render: an effect would paint the old nodes once.
  const [nodes, setNodes] = useState<CanvasNode[]>([]);
  const drawn = useMemo(
    () => foldCanvas(pictured, folds, revealed),
    [pictured, folds, revealed],
  );
  const [shown, setShown] = useState<{
    drawn: CanvasViewGraph;
    expanded: ReadonlySet<string>;
  } | null>(null);
  if (shown?.drawn !== drawn || shown.expanded !== expanded) {
    setShown({ drawn, expanded });
    setNodes((current) => flowNodes(drawn, current, moved, expanded));
  }

  const edges = useMemo(
    () => drawn.edges.map((spec) => toFlowEdge(spec, selectedEdge)),
    [drawn, selectedEdge],
  );
  const activeEdges = useMemo(
    () => activeEdgeIds(drawn.edges, activity.activities),
    [drawn, activity.activities],
  );
  const busyAgents = useMemo(
    () => busyAgentsOf(activity.activities),
    [activity.activities],
  );

  const onNodesChange = useCallback(
    (changes: NodeChangeset<CanvasNode>) =>
      setNodes((current) => changes.applyTo(current)),
    [],
  );

  const onEdgesChange = useCallback((changes: EdgeChangeset<CanvasEdge>) => {
    for (const change of changes.toArray()) {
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
    setNodes((current) => flowNodes(drawn, current, none, expanded));
    // After the nodes moved: fit what is there now.
    requestAnimationFrame(
      () => void flow.fitView({ padding: FIT_VIEW_PADDING, maxZoom: 1 }),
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

  /** A dialog's write: its failure stays in the dialog, success closes it. */
  async function runDialog(op: () => Promise<unknown>) {
    setBusy(true);
    setWriteError(null);
    setRefusal(null);
    const failure = await op()
      .then(() => null)
      .catch((cause: unknown) => ({ cause }));
    if (!failure) setDialog(null);
    await reloadAll();
    setBusy(false);
    if (failure) throw failure.cause;
  }

  function openDialog(next: Dialog) {
    setCreated(null);
    setRefusal(null);
    setDialog(next);
  }

  function openConsultation(from: string) {
    setRefusal(null);
    setFormError(null);
    setForm({ kind: "new", from, to: "" });
  }

  /** After something new appeared: show all of it. */
  function fitSoon() {
    requestAnimationFrame(
      () =>
        void flow.fitView({
          padding: FIT_VIEW_PADDING,
          maxZoom: 1,
          duration: 300,
        }),
    );
  }

  /** Docks a test chat under the canvas; the drawing makes room for it. */
  function testChat(slug: string) {
    // Opening a test chat is what starts the chat (sessions, deliveries).
    startChat();
    setDocked((current) =>
      current.includes(slug) ? current : [...current, slug],
    );
    setDockFolded(false);
    fitSoon();
  }

  const closeChat = useCallback((slug: string) => {
    setDocked((current) => current.filter((entry) => entry !== slug));
    fitSoon();
    // fitSoon only reads the flow instance, which is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function foldAll(open: boolean) {
    setFolds(open ? allFolds(pictured) : NO_FOLDS_OPEN);
    fitSoon();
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
      add: (column) => {
        setCreated(null);
        setRefusal(null);
        setDialog(
          column === "agents"
            ? { kind: "agent" }
            : column === "channels"
              ? { kind: "bind", prefill: {} }
              : { kind: "system", prefill: {} },
        );
      },
      toggleFold: (side, key) => {
        setFolds((current) => {
          const next = new Set(current[side]);
          if (!next.delete(key)) next.add(key);
          return { ...current, [side]: next };
        });
        fitSoon();
      },
      openSettings: (nodeId) => {
        setRefusal(null);
        setDialog({ kind: "settings", nodeId });
      },
      testChat,
      busyAgents,
    }),
    // fitSoon only reads the flow instance, and starting the chat is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [expanded, busy, busyAgents],
  );

  const settingsNode =
    dialog?.kind === "settings"
      ? graph.nodes.find((node) => node.id === dialog.nodeId)
      : undefined;
  const anyFoldOpen = folds.channels.size > 0 || folds.systems.size > 0;
  const dockReserve =
    docked.length === 0
      ? 0
      : DOCK_GAP + (dockFolded ? DOCK_HEIGHT.folded : DOCK_HEIGHT.open);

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
            externals: countExternals(graph),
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
            <Button
              variant="ghost"
              icon={anyFoldOpen ? "chevron-right" : "chevron-down"}
              onClick={() => foldAll(!anyFoldOpen)}
            >
              {t(anyFoldOpen ? "button.collapse_all" : "button.expand_all")}
            </Button>
            {internalSystems > 0 && (
              <Button
                variant="ghost"
                icon={allSystems ? "chevron-right" : "chevron-down"}
                aria-pressed={allSystems}
                onClick={() => {
                  setAllSystems((current) => !current);
                  fitSoon();
                }}
              >
                {t(
                  allSystems
                    ? "button.hide_internal_systems"
                    : "button.show_all_systems",
                  { count: internalSystems },
                )}
              </Button>
            )}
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
      {created && (
        <InlineNotice
          tone="info"
          title={t(`created.${created.kind}_title`, { name: created.name })}
          onDismiss={() => setCreated(null)}
          actions={
            <TextLink href={created.href} icon="arrow-right">
              {t(`created.${created.kind}_open`)}
            </TextLink>
          }
        >
          {t(`created.${created.kind}_body`)}
        </InlineNotice>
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
            <Button
              variant="primary"
              icon="plus"
              onClick={() => openDialog({ kind: "agent" })}
            >
              {t("add.agent_button")}
            </Button>
          }
        />
      ) : (
        <div className="grid items-start gap-16 min-[1100px]:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex min-w-0 flex-col" style={{ gap: DOCK_GAP }}>
            <CanvasViewContext.Provider value={view}>
              <ActiveEdgesContext.Provider value={activeEdges}>
                <AgentCanvas
                  reserve={dockReserve}
                  nodes={nodes}
                  edges={edges}
                  onNodesChange={onNodesChange}
                  onEdgesChange={onEdgesChange}
                  onNodeDragStop={onNodeDragStop}
                  onConnect={onConnect}
                  onNodeDoubleClick={(_event, node) => {
                    if (
                      node.type === "agent" ||
                      node.type === "channel" ||
                      node.type === "system"
                    ) {
                      view.openSettings(node.id);
                    }
                  }}
                  nodesConnectable={!busy}
                  aria-label={t("page.canvas_label")}
                />
              </ActiveEdgesContext.Provider>
            </CanvasViewContext.Provider>
            <CanvasChatDock
              slugs={docked}
              folded={dockFolded}
              agentName={agentName}
              onFold={() => {
                setDockFolded((value) => !value);
                fitSoon();
              }}
              onClose={closeChat}
              onRunning={setChatting}
            />
          </div>
          <CanvasInspector
            selection={selection}
            activity={{
              count: activity.activities.length,
              available: activity.available,
              turns: activity.turnsAvailable,
            }}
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
              bind: (prefill) => openDialog({ kind: "bind", prefill }),
              grant: (prefill) => openDialog({ kind: "system", prefill }),
              consult: openConsultation,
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
      {dialog?.kind === "agent" && (
        <CreateOrchestratorModal
          onClose={() => setDialog(null)}
          onCreated={(slug) => {
            setDialog(null);
            void reloadAll().then(() => {
              setCreated({
                kind: "agent",
                name: slug,
                href: `/agents/orchestrators/${encodeURIComponent(slug)}`,
              });
              fitSoon();
            });
          }}
        />
      )}
      {dialog?.kind === "bind" && (
        <CanvasBindModal
          channels={channels.data}
          channelTypes={channelTypesOf(graph)}
          agents={linkableAgents(agentList ?? [])}
          prefill={dialog.prefill}
          errorText={errorText}
          onSubmit={(channelType, channelKey, agentSlug) =>
            runDialog(() =>
              setChannelBinding(channelType, channelKey, agentSlug),
            )
          }
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "system" && (
        <CanvasSystemModal
          agents={linkableAgents(agentList ?? [])}
          plugins={grantablePlugins(graph)}
          prefill={dialog.prefill}
          errorText={errorText}
          onSubmit={(agentSlug, pluginId) =>
            runDialog(() =>
              broadReach.guard(agentName(agentSlug), (confirm) =>
                toggleAgentPlugin(agentSlug, pluginId, true, {
                  confirmBroadReach: confirm,
                }),
              ),
            )
          }
          onAddServer={() => setDialog({ kind: "server" })}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "server" && (
        <AddServerModal
          onClose={() => setDialog(null)}
          onCreated={async (server) => {
            setDialog(null);
            await reloadAll();
            setCreated({
              kind: "server",
              name: server.name,
              href: `/capabilities/mcp?server=${encodeURIComponent(server.id)}`,
            });
            fitSoon();
          }}
        />
      )}
      {settingsNode?.type === "agent" && (
        <AgentSettingsModal
          data={settingsNode.data}
          agent={agentList?.find(
            (agent) => agent.slug === settingsNode.data.slug,
          )}
          errorText={errorText}
          onSaved={reloadAll}
          onTestChat={() => {
            setDialog(null);
            testChat(settingsNode.data.slug);
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {settingsNode?.type === "system" && (
        <SystemSettingsModal
          data={settingsNode.data}
          agents={linkableAgents(agentList ?? [])}
          busy={busy}
          onGrant={setGrant}
          onClose={() => setDialog(null)}
        />
      )}
      {settingsNode?.type === "channel" && (
        <ChannelSettingsModal
          data={settingsNode.data}
          agents={linkableAgents(agentList ?? [])}
          busy={busy}
          onBind={(channelKey, agentSlug) =>
            void run(() =>
              agentSlug === null
                ? clearChannelBinding(settingsNode.data.channelType, channelKey)
                : setChannelBinding(
                    settingsNode.data.channelType,
                    channelKey,
                    agentSlug,
                  ),
            )
          }
          onAdd={() =>
            openDialog({
              kind: "bind",
              prefill: { channelType: settingsNode.data.channelType },
            })
          }
          onClose={() => setDialog(null)}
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
