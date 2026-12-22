"use client";

import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  Button,
  Checkbox,
  Code,
  EmptyState,
  Hint,
  Pane,
  ProgressBeam,
  Row,
  Segmented,
  Skeleton,
  Spacer,
  Stack,
} from "@/components/ui";
import { useResource } from "@/lib/use-resource";

import {
  getGraphIssues,
  getGraphMemories,
  getGraphNeighbors,
  getGraphPlans,
  getGraphRun,
  getGraphSession,
  getGraphSessions,
  getGraphStats,
  getGraphTopics,
} from "../knowledge-api";
import { KnowledgePage, useKnowledgeCrumbs } from "../shared/page-shell";
import { isLoopbackOnly, SourceFailure } from "../shared/source-failure";
import { useKnowledgeFormat } from "../shared/use-knowledge-format";
import { GraphList } from "./graph-list";
import {
  createLimiter,
  DEFAULT_LAYERS,
  type GraphLayers,
  type GraphNode,
  type RunTraceView,
  type SessionView,
} from "./graph-types";
import { NodeDetail } from "./node-detail";
import { ALL_MEMORIES, ALL_SESSIONS, SessionList } from "./session-list";
import { isLoaded, useLazyCache } from "./use-lazy-cache";

const GraphCanvas = dynamic(
  () => import("./graph-canvas").then((module) => module.GraphCanvas),
  {
    ssr: false,
    loading: () => <Skeleton height={560} />,
  },
);

type ViewMode = "graph" | "list" | "memory";

const OVERLAY_KEY = "all";
const sessionLimit = createLimiter(4);

const SESSION_LAYERS: (keyof GraphLayers)[] = [
  "entities",
  "crossRefs",
  "mentions",
  "trace",
  "memories",
];
const OVERLAY_LAYERS: (keyof GraphLayers)[] = ["topics", "issues", "plans"];

export function GraphScreen() {
  const t = useTranslations("graph");
  const crumbs = useKnowledgeCrumbs();
  const format = useKnowledgeFormat();

  const stats = useResource(() => getGraphStats(), []);
  const sessionList = useResource(() => getGraphSessions(), []);
  const sessionsCache = useLazyCache<SessionView>((scope) =>
    sessionLimit(() => getGraphSession(scope)),
  );
  const runs = useLazyCache<RunTraceView>(getGraphRun);
  const neighbors = useLazyCache<GraphNode[]>((id) =>
    getGraphNeighbors(id).then((res) => res.neighbors),
  );
  const memories = useLazyCache(getGraphMemories);
  const topics = useLazyCache(() => getGraphTopics());
  const issues = useLazyCache(() => getGraphIssues());
  const plans = useLazyCache(getGraphPlans);

  const [mode, setMode] = useState<ViewMode>("graph");
  const [selected, setSelected] = useState(ALL_SESSIONS);
  const [node, setNode] = useState<GraphNode | null>(null);
  const [filter, setFilter] = useState("");
  const [layers, setLayers] = useState(DEFAULT_LAYERS);

  const sessions = useMemo(
    () => sessionList.data?.sessions ?? [],
    [sessionList.data],
  );
  const single = selected !== ALL_SESSIONS && selected !== ALL_MEMORIES;
  const { ensure: ensureSession } = sessionsCache;
  const { ensure: ensureRun } = runs;
  const { ensure: ensureMemory } = memories;
  const { ensure: ensureTopics } = topics;
  const { ensure: ensureIssues } = issues;
  const { ensure: ensurePlans } = plans;

  useEffect(() => {
    if (single) ensureSession(selected);
    if (selected !== ALL_SESSIONS) return;
    for (const session of sessions) ensureSession(session.scope);
  }, [selected, single, sessions, ensureSession]);

  const activeView = single ? sessionsCache.entries[selected] : undefined;
  const loadedView = isLoaded(activeView) ? activeView : null;

  useEffect(() => {
    if (mode !== "graph" || !loadedView) return;
    for (const { turn } of loadedView.turns) ensureRun(turn.id);
  }, [mode, loadedView, ensureRun]);

  const memoryKey = single ? selected : ALL_SESSIONS;
  const memoriesNeeded =
    selected === ALL_MEMORIES || mode === "memory" || layers.memories;

  useEffect(() => {
    if (memoriesNeeded) ensureMemory(memoryKey);
  }, [memoriesNeeded, memoryKey, ensureMemory, memories.entries]);

  useEffect(() => {
    if (layers.topics) ensureTopics(OVERLAY_KEY);
  }, [layers.topics, ensureTopics, topics.entries]);

  useEffect(() => {
    if (layers.issues) ensureIssues(OVERLAY_KEY);
  }, [layers.issues, ensureIssues, issues.entries]);

  useEffect(() => {
    if (layers.plans && single) ensurePlans(selected);
  }, [layers.plans, single, selected, ensurePlans, plans.entries]);

  const allViews = useMemo(
    () =>
      selected === ALL_SESSIONS
        ? sessions
            .map((session) => sessionsCache.entries[session.scope])
            .filter(isLoaded)
        : [],
    [selected, sessions, sessionsCache.entries],
  );

  const loadedRuns = useMemo(() => {
    const out: Record<string, RunTraceView> = {};
    for (const [key, value] of Object.entries(runs.entries)) {
      if (isLoaded(value)) out[key] = value;
    }
    return out;
  }, [runs.entries]);

  const expansions = useMemo(
    () =>
      Object.entries(neighbors.entries).flatMap(([source, value]) =>
        isLoaded(value) ? [{ source, neighbors: value }] : [],
      ),
    [neighbors.entries],
  );

  const memoryEntry = memories.entries[memoryKey];
  const memoryView = isLoaded(memoryEntry) ? memoryEntry : null;
  const topicEntry = topics.entries[OVERLAY_KEY];
  const issueEntry = issues.entries[OVERLAY_KEY];
  const planEntry = single ? plans.entries[selected] : undefined;

  const missingLayers = [
    memoriesNeeded && memoryEntry === "missing" ? "memories" : null,
    layers.topics && topicEntry === "missing" ? "topics" : null,
    layers.issues && issueEntry === "missing" ? "issues" : null,
    layers.plans && planEntry === "missing" ? "plans" : null,
  ].filter((layer): layer is string => layer !== null);

  const expand = useCallback(
    (id: string) => {
      neighbors.ensure(id);
      if (loadedView?.turns.some(({ turn }) => turn.id === id)) ensureRun(id);
    },
    [neighbors, loadedView, ensureRun],
  );

  const findNode = (id: string): GraphNode | null => {
    for (const view of Object.values(sessionsCache.entries)) {
      if (!isLoaded(view)) continue;
      for (const { turn, entities } of view.turns) {
        if (turn.id === id) return turn;
        const entity = entities.find((candidate) => candidate.id === id);
        if (entity) return entity;
      }
    }
    return null;
  };

  const selectScope = (scope: string) => {
    setSelected(scope);
    setNode(null);
    if (scope === ALL_MEMORIES) setMode("memory");
    else if (mode === "memory" && scope === ALL_SESSIONS) setMode("graph");
    else if (mode === "list" && scope === ALL_SESSIONS) setMode("graph");
  };

  const reload = () => {
    void stats.reload();
    void sessionList.reload();
    sessionsCache.reset();
    runs.reset();
    neighbors.reset();
    memories.reset();
    topics.reset();
    issues.reset();
    plans.reset();
    setNode(null);
  };

  // The memory is gone: every cached view that may still hold it is stale.
  const memoryDeleted = () => {
    setNode(null);
    neighbors.reset();
    memories.reset();
    topics.reset();
    issues.reset();
    void stats.reload();
  };

  const neighborEntry = node ? neighbors.entries[node.id] : undefined;
  const failure = stats.error ?? sessionList.error;
  const loadedCount = allViews.length;
  const total = sessions.length;
  const loadingAll = selected === ALL_SESSIONS && loadedCount < total;
  const focusMemories = selected === ALL_MEMORIES || mode === "memory";
  const memoryWaiting = focusMemories && !memoryView;
  const canvasMode = mode !== "list" || selected === ALL_MEMORIES;

  const header =
    selected === ALL_MEMORIES
      ? t("view.all_memories", { count: memoryView?.memories.length ?? 0 })
      : selected === ALL_SESSIONS
        ? t("view.all_sessions", { loaded: loadedCount, total })
        : selected;

  return (
    <KnowledgePage
      breadcrumbs={[crumbs.root, { label: t("title.page") }]}
      title={t("title.page")}
      description={t("description.page")}
      meta={
        <Hint>
          {stats.data
            ? t("stats.summary", {
                nodes: format.count(stats.data.nodes),
                edges: format.count(stats.data.edges),
                sessions: format.count(stats.data.byNodeType["Session"] ?? 0),
                turns: format.count(stats.data.byNodeType["Turn"] ?? 0),
                memories: format.count(
                  stats.data.byNodeType["MemorableKnowledge"] ?? 0,
                ),
              })
            : stats.error !== undefined
              ? t("stats.unavailable")
              : t("stats.loading")}
        </Hint>
      }
      actions={
        <Button
          size={32}
          icon="refresh"
          loading={stats.loading}
          onClick={reload}
        >
          {t("button.reload")}
        </Button>
      }
    >
      {failure !== undefined && !sessionList.data ? (
        <SourceFailure
          error={failure}
          title={t("title.page")}
          unavailable={t(
            isLoopbackOnly(failure)
              ? "error.dev_loopback_only"
              : "error.dev_endpoints",
          )}
          onRetry={reload}
        />
      ) : (
        <>
          {!sessionList.loading && total === 0 && selected === ALL_SESSIONS ? (
            <EmptyState
              message={t("empty.no_sessions")}
              hint={t("empty.no_sessions_hint")}
            />
          ) : null}

          <div className="grid grid-cols-[280px_minmax(0,1fr)] items-start gap-16 max-lg:grid-cols-1">
            <SessionList
              sessions={sessions}
              views={sessionsCache.entries}
              selected={selected}
              filter={filter}
              onFilter={setFilter}
              onSelect={selectScope}
            />
            <Stack gap={12} className="min-w-0">
              <Pane pad={14}>
                <Row gap={14} className="flex-wrap">
                  {canvasMode &&
                    mode === "graph" &&
                    SESSION_LAYERS.map((layer) => (
                      <LayerToggle
                        key={layer}
                        layer={layer}
                        layers={layers}
                        onChange={setLayers}
                      />
                    ))}
                  {canvasMode &&
                    OVERLAY_LAYERS.map((layer) => (
                      <LayerToggle
                        key={layer}
                        layer={layer}
                        layers={layers}
                        disabled={layer === "plans" && !single}
                        onChange={setLayers}
                      />
                    ))}
                  <Spacer />
                  <Segmented
                    aria-label={t("view.label")}
                    options={[
                      {
                        value: "graph" as const,
                        label: t("view.graph"),
                        disabled: selected === ALL_MEMORIES,
                      },
                      {
                        value: "list" as const,
                        label: t("view.list"),
                        disabled: !single,
                      },
                      { value: "memory" as const, label: t("view.memory") },
                    ]}
                    value={mode}
                    onChange={setMode}
                  />
                </Row>
              </Pane>
              {loadingAll && (
                <ProgressBeam
                  label={t("view.loading_sessions")}
                  value={total > 0 ? (loadedCount / total) * 100 : 0}
                />
              )}
              <Row justify="between">
                <Code size={12} color="meta">
                  {header}
                </Code>
                {missingLayers.length > 0 && (
                  <Hint>
                    {t("view.layers_missing", {
                      layers: missingLayers
                        .map((layer) => t(`layer.${layer}`))
                        .join(", "),
                    })}
                  </Hint>
                )}
              </Row>
              <Pane flush>
                {single && activeView === "missing" ? (
                  <div className="p-14">
                    <Hint>{t("view.session_missing")}</Hint>
                  </div>
                ) : mode === "list" && single ? (
                  loadedView ? (
                    <GraphList
                      view={loadedView}
                      runs={runs.entries}
                      onLoadRun={ensureRun}
                      onSelectEntity={(id) => {
                        expand(id);
                        setMode("graph");
                        const found = findNode(id);
                        if (found) setNode(found);
                      }}
                    />
                  ) : (
                    <div className="p-14">
                      <Hint>{t("view.loading_session")}</Hint>
                    </div>
                  )
                ) : (single && !loadedView) || memoryWaiting ? (
                  <Skeleton height={560} />
                ) : (
                  <GraphCanvas
                    session={focusMemories ? null : loadedView}
                    extraSessions={focusMemories ? [] : allViews}
                    runs={single ? loadedRuns : {}}
                    expansions={expansions}
                    layers={
                      focusMemories ? { ...layers, memories: true } : layers
                    }
                    memoryView={
                      focusMemories || layers.memories ? memoryView : null
                    }
                    focusMemories={focusMemories}
                    topicOverlay={
                      layers.topics && isLoaded(topicEntry) ? topicEntry : null
                    }
                    issueOverlay={
                      layers.issues && isLoaded(issueEntry) ? issueEntry : null
                    }
                    planOverlay={
                      layers.plans && isLoaded(planEntry) ? planEntry : null
                    }
                    selectedId={node?.id ?? null}
                    onSelectNode={setNode}
                    onExpandNode={expand}
                    detail={
                      node ? (
                        <NodeDetail
                          key={node.id}
                          node={node}
                          neighbors={
                            isLoaded(neighborEntry) ? neighborEntry : undefined
                          }
                          loadingNeighbors={neighborEntry === "loading"}
                          provenance={
                            memoryView?.memories.find(
                              (memory) => memory.node.id === node.id,
                            ) ?? null
                          }
                          onSelect={setNode}
                          onExpand={expand}
                          onClose={() => setNode(null)}
                          onMemoryDeleted={memoryDeleted}
                        />
                      ) : undefined
                    }
                  />
                )}
              </Pane>
            </Stack>
          </div>
        </>
      )}
    </KnowledgePage>
  );
}

function LayerToggle({
  layer,
  layers,
  disabled,
  onChange,
}: {
  layer: keyof GraphLayers;
  layers: GraphLayers;
  disabled?: boolean;
  onChange: (next: GraphLayers) => void;
}) {
  const t = useTranslations("graph");
  return (
    <Checkbox
      label={t(`layer.${layer}`)}
      checked={layers[layer]}
      disabled={disabled}
      onChange={(event) =>
        onChange({ ...layers, [layer]: event.target.checked })
      }
    />
  );
}
