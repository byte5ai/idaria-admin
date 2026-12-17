"use client";

import { countBy, sortBy } from "lodash";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import {
  Button,
  Code,
  ErrorBlock,
  Hint,
  InlineNotice,
  Menu,
  Page,
  PageHeader,
  Pane,
  Stack,
  Table,
  TableScroll,
  TableSkeletonRows,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { Disclosure } from "@/features/workbench/disclosure";
import {
  type AgentChangeResult,
  deleteOperatorAgent,
  listAgentPluginCatalog,
  listOperatorAgents,
  listOperatorArchetypes,
  type OperatorAgentDto,
  patchOperatorAgent,
  triggerAgentReload,
} from "@/lib/core/agents";
import { getLastTurn } from "@/lib/core/api";
import { runtimeUnavailableCause } from "@/lib/core/runtime-readiness";
import { useResource } from "@/lib/use-resource";

import { rowProps } from "../../privacy/row-props";
import { AgentAvatar } from "../../workbench/agent-avatar";
import { loadCanvasIdentities } from "../canvas/canvas-api";
import { channelTypesOf, isDefaultAgent } from "../shared/agent-format";
import { AgentReachSummary } from "../shared/agent-reach";
import { AgentRuntimeSetupState } from "../shared/agent-runtime-setup-state";
import { AgentStatus } from "../shared/agent-status";
import { useBroadReachConfirm } from "../shared/broad-reach";
import { AgentAudience } from "./agent-audience";
import { RowActions } from "./agent-row";
import { ArchetypePane, type PluginNavLink } from "./archetype-pane";
import { archetypeSections, standardAgents } from "./archetype-sections";
import { CreateAgentModal } from "./create-agent-modal";
import { DefaultAgentsPane } from "./default-agents-pane";
import {
  DeletedAgentsPane,
  EndOfServiceNotice,
  type EndOfServiceResult,
} from "./end-of-service";
import { isExecutionIdle, loadExecutionOverview } from "./execution";
import { ExecutionPane } from "./execution-pane";
import { FirstAgentPane } from "./first-agent-pane";
import { RoutingTestPane, StandardPane } from "./platform-panes";

/** The archetype to create an agent of; standard agents have `/agents/new`. */
type Creating = { id: string; name: string } | null;

export function AgentListScreen({
  pluginNav = [],
}: {
  /** Plugin nav entries: the engine's facilitations view links from here. */
  pluginNav?: readonly PluginNavLink[];
}) {
  const t = useTranslations("agents");
  const tIndex = useTranslations("agents_index");
  const router = useRouter();
  const agents = useResource(() => listOperatorAgents());
  const catalog = useResource(() => listAgentPluginCatalog());
  // Never rejects: `null` = a middleware without the endpoint.
  const archetypes = useResource(() => listOperatorArchetypes());
  // Only colours the situation line, so its failure is not an error here.
  const lastTurn = useResource(() =>
    getLastTurn()
      .then((response) => response.lastTurn)
      .catch(() => null),
  );
  const broadReach = useBroadReachConfirm();
  const [creating, setCreating] = useState<Creating>(null);
  const [busy, setBusy] = useState(false);
  const [writeError, setWriteError] = useState<unknown>(undefined);
  const [writeWhat, setWriteWhat] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);
  const [endOfService, setEndOfService] = useState<EndOfServiceResult | null>(
    null,
  );
  // Bumped after a delete or a create: deleted agents and running processes re-read.
  const [revision, setRevision] = useState(0);

  const execution = useResource(() => loadExecutionOverview(), [revision]);
  // Idle is the normal case and goes to the other settings; a failed read
  // and a stop in effect stay visible.
  const executionBusy = execution.data
    ? !isExecutionIdle(execution.data)
    : execution.error !== undefined;

  const all = useMemo(() => agents.data?.agents ?? [], [agents.data]);
  // Agents out of service go last; otherwise the server's order holds.
  const list = useMemo(
    () =>
      sortBy(standardAgents(all), (agent) =>
        agent.status === "enabled" ? 0 : 1,
      ),
    [all],
  );
  // Pictures only decorate: until they are there, and without them, initials.
  const identities = useResource(() => loadCanvasIdentities(list), [list]);
  const sameName = useMemo(() => countBy(list, "name"), [list]);
  const sections = useMemo(
    () =>
      archetypes.data === undefined
        ? []
        : archetypeSections(all, archetypes.data),
    [all, archetypes.data],
  );
  const defaultId = agents.data?.default_agent_id ?? null;
  const defaultSlug =
    list.find((agent) => agent.id === defaultId)?.slug ?? null;

  const channelTypes = useMemo(
    () => channelTypesOf(catalog.data?.items ?? []),
    [catalog.data],
  );

  /** One write at a time; the list is re-read after each. */
  async function run(
    op: () => Promise<unknown>,
    whatOf?: (cause: unknown) => string | undefined,
  ): Promise<boolean> {
    setBusy(true);
    setWriteError(undefined);
    setWriteWhat(undefined);
    setNotice(null);
    const ok = await op()
      .then(() => true)
      .catch((cause: unknown) => {
        setWriteError(cause);
        setWriteWhat(whatOf?.(cause));
        return false;
      });
    await agents.reload();
    setBusy(false);
    return ok;
  }

  /** #2088: a disable or a delete answers with what ended with the agent. */
  function recordChange(
    agent: OperatorAgentDto,
    change: "disabled" | "deleted",
    result: AgentChangeResult | undefined,
  ) {
    if (result?.end_of_service) {
      setEndOfService({
        agentName: agent.name,
        change,
        report: result.end_of_service,
      });
    }
    if (change === "deleted") setRevision((value) => value + 1);
  }

  async function toggleAgent(agent: OperatorAgentDto) {
    const disabling = agent.status === "enabled";
    const result = await patchOperatorAgent(agent.slug, {
      status: disabling ? "disabled" : "enabled",
    });
    if (disabling) recordChange(agent, "disabled", result);
    return result;
  }

  async function deleteAgent(agent: OperatorAgentDto) {
    const result = await deleteOperatorAgent(agent.slug);
    recordChange(agent, "deleted", result);
    await agents.reload();
    return result;
  }

  const setupCause = agents.error
    ? runtimeUnavailableCause(agents.error)
    : null;
  const notRunning = list.filter(
    (agent) => agent.status === "enabled" && !agent.active,
  );
  const situation =
    agents.data && agents.error === undefined && lastTurn.data !== undefined
      ? {
          context: t("situation.count", {
            count: list.length,
            active: list.filter((agent) => agent.active).length,
          }),
          attention:
            lastTurn.data?.status === "failed"
              ? t("situation.failed_turn")
              : notRunning[0] &&
                t("situation.inactive", {
                  count: notRunning.length,
                  name: notRunning[0].name,
                }),
        }
      : undefined;
  const header = (
    <PageHeader
      title={t("page.title")}
      breadcrumbs={[
        { label: t("page.agents") },
        { label: t("page.title"), href: "/agents/all" },
      ]}
      situation={situation}
      description={t("page.description")}
      actions={
        setupCause === null && (
          <>
            <Button variant="primary" icon="plus" href="/agents/new">
              {t("button.create")}
            </Button>
            <Menu
              label={t("button.more")}
              items={[
                {
                  label: t("button.reload_registry"),
                  disabled: busy,
                  onSelect: () =>
                    void run(async () => {
                      const result = await triggerAgentReload();
                      setNotice(
                        t("page.reload_done", { actions: result.actions }),
                      );
                    }),
                },
              ]}
            />
          </>
        )
      }
    />
  );

  if (setupCause !== null) {
    return (
      <Page>
        {header}
        <AgentRuntimeSetupState cause={setupCause} />
      </Page>
    );
  }

  const rowCallbacks = {
    locked: busy,
    onToggle: (agent: OperatorAgentDto) => run(() => toggleAgent(agent)),
    onDelete: (agent: OperatorAgentDto) => deleteAgent(agent),
  };
  const pane = (section: (typeof sections)[number]) => (
    <ArchetypePane
      key={section.id}
      section={section}
      pluginNav={pluginNav}
      onCreate={(id, name) => setCreating({ id, name })}
      {...rowCallbacks}
    />
  );

  return (
    <Page>
      {header}
      {broadReach.dialog}
      <FirstAgentPane />
      {agents.error !== undefined && agents.data === undefined ? (
        <ErrorBlock
          title={t("page.load_error")}
          error={agents.error}
          onRetry={() => void agents.reload()}
        />
      ) : (
        <>
          {writeError !== undefined && (
            <ErrorBlock error={writeError} what={writeWhat} />
          )}
          {notice && <InlineNotice tone="info" title={notice} />}
          {endOfService && (
            <EndOfServiceNotice
              result={endOfService}
              onDismiss={() => setEndOfService(null)}
            />
          )}
          {catalog.error !== undefined && (
            <InlineNotice
              tone="warn"
              title={t("page.catalog_error")}
              actions={
                <Button
                  size={32}
                  icon="refresh"
                  onClick={() => void catalog.reload()}
                >
                  {t("button.reload")}
                </Button>
              }
            />
          )}
          <Pane flush>
            {agents.data && list.length === 0 ? (
              <div className="p-18">
                <Hint>{t("table.empty")}</Hint>
              </div>
            ) : (
              <TableScroll>
                <Table rowHeight={52}>
                  <thead>
                    <tr>
                      <Th>{t("table.agent")}</Th>
                      <Th className="w-260">{tIndex("audience.title")}</Th>
                      <Th className="w-60" />
                    </tr>
                  </thead>
                  <tbody>
                    {!agents.data && <TableSkeletonRows rows={4} columns={3} />}
                    {list.map((agent) => {
                      const isDefault = isDefaultAgent(agent, defaultId);
                      const enabled = agent.status === "enabled";
                      return (
                        <Tr
                          key={agent.id}
                          muted={!enabled}
                          {...rowProps(() =>
                            router.push(
                              `/agents/all/${encodeURIComponent(agent.slug)}`,
                            ),
                          )}
                        >
                          <Td strong>
                            <div className="flex items-center gap-12">
                              <AgentAvatar
                                name={agent.name}
                                url={
                                  identities.data?.bySlug.get(agent.slug)
                                    ?.avatarUrl
                                }
                              />
                              <div className="flex min-w-0 flex-col gap-2">
                                <span className="inline-flex items-baseline gap-8">
                                  <span className="text-14 font-medium text-ink">
                                    {agent.name}
                                  </span>
                                  {(sameName[agent.name] ?? 0) > 1 && (
                                    <Code size={12} color="meta">
                                      {agent.slug}
                                    </Code>
                                  )}
                                  {isDefault && (
                                    <span className="text-12 text-meta">
                                      {t("table.standard")}
                                    </span>
                                  )}
                                </span>
                                {agent.description && (
                                  <span className="line-clamp-1 text-13 font-normal text-meta">
                                    {agent.description}
                                  </span>
                                )}
                                <AgentStatus agent={agent} quiet />
                                {agent.reach?.broad && (
                                  <AgentReachSummary reach={agent.reach} />
                                )}
                              </div>
                            </div>
                          </Td>
                          <Td>
                            <AgentAudience agent={agent} />
                          </Td>
                          <Td>
                            {/* The row opens the agent; its controls must not. */}
                            <div onClick={(event) => event.stopPropagation()}>
                              <RowActions
                                agent={agent}
                                locked={busy}
                                run={run}
                                reload={agents.reload}
                                onToggle={toggleAgent}
                                onDelete={deleteAgent}
                              />
                            </div>
                          </Td>
                        </Tr>
                      );
                    })}
                  </tbody>
                </Table>
              </TableScroll>
            )}
          </Pane>
          {sections.filter((section) => section.agents.length > 0).map(pane)}
        </>
      )}
      {executionBusy && <ExecutionPane overview={execution} />}
      <DeletedAgentsPane refreshKey={revision} />
      {agents.data && (
        <Disclosure label={t("page.more_settings")}>
          <Stack gap={20}>
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-20">
              <StandardPane
                agents={list}
                defaultSlug={defaultSlug}
                locked={busy}
                run={run}
                guard={broadReach.guard}
              />
              <RoutingTestPane channelTypes={channelTypes} locked={busy} />
            </div>
            <DefaultAgentsPane
              agents={list}
              channelTypes={channelTypes}
              locked={busy}
              guard={broadReach.guard}
            />
            {sections
              .filter((section) => section.agents.length === 0)
              .map(pane)}
            {!executionBusy && <ExecutionPane overview={execution} />}
          </Stack>
        </Disclosure>
      )}
      {creating !== null && (
        <CreateAgentModal
          archetype={creating}
          onClose={() => {
            setCreating(null);
            setRevision((value) => value + 1);
            void agents.reload();
          }}
        />
      )}
    </Page>
  );
}
