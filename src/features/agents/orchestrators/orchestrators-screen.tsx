"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import {
  Button,
  Code,
  ConfirmAction,
  ErrorBlock,
  Hint,
  InlineNotice,
  Menu,
  Page,
  PageHeader,
  Pane,
  Skeleton,
  Stack,
  Status,
  Switch,
  Table,
  TableScroll,
  TableSkeletonRows,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import {
  deleteOperatorAgent,
  drainAgentSessions,
  isModelRef,
  killAgentSessions,
  listAgentPluginCatalog,
  listOperatorAgents,
  type OperatorAgentDto,
  patchOperatorAgent,
  triggerAgentReload,
} from "@/lib/core/agents";
import { getLastTurn } from "@/lib/core/api";
import { runtimeUnavailableCause } from "@/lib/core/runtime-readiness";
import { useResource } from "@/lib/use-resource";

import { PluginAssignment } from "../detail/plugin-assignment";
import {
  deriveChannelType,
  fallbackRefOf,
  isFallbackAgent,
  refLabel,
} from "../shared/agent-format";
import { OrchestratorSetupState } from "../shared/orchestrator-setup-state";
import { CreateOrchestratorModal } from "./create-orchestrator-modal";
import { OrchestratorAdvanced } from "./orchestrator-advanced";
import { RoutingTestPane, StandardPane } from "./platform-panes";

function ModelCell({ agent }: { agent: OperatorAgentDto }) {
  const t = useTranslations("orchestrators");
  const policy = agent.model_policy;
  const fallback = fallbackRefOf(policy);
  return (
    <span className="text-13">
      {policy && isModelRef(policy.primary) ? (
        <Code size={12} color="text">
          {refLabel(policy.primary)}
        </Code>
      ) : agent.effective_model ? (
        t("table.model_auto_resolved", { model: agent.effective_model })
      ) : (
        t("table.model_auto")
      )}
      {fallback && (
        <>
          <br />
          <Hint>
            {t("table.model_fallback", {
              model: fallback === "auto" ? t("table.model_auto") : fallback,
            })}
          </Hint>
        </>
      )}
    </span>
  );
}

function RowActions({
  agent,
  isFallback,
  locked,
  run,
  reload,
}: {
  agent: OperatorAgentDto;
  isFallback: boolean;
  locked: boolean;
  run: (op: () => Promise<unknown>) => Promise<boolean>;
  reload: () => Promise<void>;
}) {
  const t = useTranslations("orchestrators");
  const enabled = agent.status === "enabled";

  return (
    <div className="flex min-w-0 items-center justify-start gap-8">
      {isFallback ? (
        <Hint>{t("table.fixed")}</Hint>
      ) : (
        <Switch
          checked={enabled}
          disabled={locked}
          aria-label={t("table.toggle", { slug: agent.slug })}
          onChange={(next) =>
            void run(() =>
              patchOperatorAgent(agent.slug, {
                status: next ? "enabled" : "disabled",
              }),
            )
          }
        />
      )}
      <ConfirmAction
        level={2}
        tone="down"
        title={t("kill.title", { slug: agent.slug })}
        confirmLabel={t("button.kill")}
        acknowledgeLabel={t("kill.acknowledge")}
        onConfirm={() => killAgentSessions(agent.slug).then(() => reload())}
        trigger={({ start: startKill }) => (
          <ConfirmAction
            level={3}
            tone="down"
            title={t("delete.title", { slug: agent.slug })}
            confirmLabel={t("button.delete")}
            acknowledgeLabel={t("delete.acknowledge")}
            typeValue={agent.slug}
            typeLabel={t("delete.type_label", { slug: agent.slug })}
            onConfirm={() =>
              deleteOperatorAgent(agent.slug).then(() => reload())
            }
            trigger={({ start: startDelete }) => (
              <Menu
                label={t("table.actions", { slug: agent.slug })}
                items={[
                  {
                    label: t("button.open_details"),
                    href: `/agents/orchestrators/${encodeURIComponent(agent.slug)}`,
                  },
                  {
                    label: t("button.drain"),
                    disabled: locked,
                    onSelect: () =>
                      void run(() => drainAgentSessions(agent.slug)),
                  },
                  {
                    label: t("button.kill"),
                    danger: true,
                    disabled: locked,
                    onSelect: startKill,
                  },
                  ...(isFallback
                    ? []
                    : [
                        {
                          label: t("button.delete"),
                          danger: true,
                          disabled: locked,
                          onSelect: startDelete,
                        },
                      ]),
                ]}
              />
            )}
          >
            {t("delete.body")}
          </ConfirmAction>
        )}
      >
        {t("kill.body")}
      </ConfirmAction>
    </div>
  );
}

export function OrchestratorsScreen() {
  const t = useTranslations("orchestrators");
  const agents = useResource(() => listOperatorAgents());
  const catalog = useResource(() => listAgentPluginCatalog());
  // Only colours the situation line, so its failure is not an error here.
  const lastTurn = useResource(() =>
    getLastTurn()
      .then((response) => response.lastTurn)
      .catch(() => null),
  );
  const [creating, setCreating] = useState(false);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [writeError, setWriteError] = useState<unknown>(undefined);
  const [notice, setNotice] = useState<string | null>(null);

  const list = useMemo(() => agents.data?.agents ?? [], [agents.data]);
  const fallbackId = agents.data?.fallback_agent_id ?? null;
  const fallbackSlug =
    list.find((agent) => agent.id === fallbackId)?.slug ?? null;

  const channelTypes = useMemo(
    () =>
      [
        ...new Set(
          (catalog.data?.items ?? [])
            .filter((entry) => entry.kind === "channel")
            .map((entry) => deriveChannelType(entry.id)),
        ),
      ].sort(),
    [catalog.data],
  );

  /** One write at a time; the list is re-read after each. */
  async function run(op: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setWriteError(undefined);
    setNotice(null);
    const ok = await op()
      .then(() => true)
      .catch((cause: unknown) => {
        setWriteError(cause);
        return false;
      });
    await agents.reload();
    setBusy(false);
    return ok;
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
        { label: t("page.title"), href: "/agents/orchestrators" },
      ]}
      situation={situation}
      description={t("page.description")}
      actions={
        setupCause === null && (
          <>
            <Button
              variant="ghost"
              icon="refresh"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const result = await triggerAgentReload();
                  setNotice(t("page.reload_done", { actions: result.actions }));
                })
              }
            >
              {t("button.reload_registry")}
            </Button>
            <Button
              variant="primary"
              icon="plus"
              disabled={busy}
              onClick={() => setCreating(true)}
            >
              {t("button.create")}
            </Button>
          </>
        )
      }
    />
  );

  if (setupCause !== null) {
    return (
      <Page>
        {header}
        <OrchestratorSetupState cause={setupCause} />
      </Page>
    );
  }

  return (
    <Page>
      {header}
      {agents.error !== undefined && agents.data === undefined ? (
        <ErrorBlock
          title={t("page.load_error")}
          error={agents.error}
          onRetry={() => void agents.reload()}
        />
      ) : (
        <>
          {writeError !== undefined && <ErrorBlock error={writeError} />}
          {notice && <InlineNotice tone="info" title={notice} />}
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
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-20">
            {agents.data ? (
              <StandardPane
                agents={list}
                fallbackSlug={fallbackSlug}
                locked={busy}
                run={run}
              />
            ) : (
              <Skeleton height={190} />
            )}
            <RoutingTestPane channelTypes={channelTypes} locked={busy} />
          </div>
          <Pane
            flush
            title={
              agents.data
                ? t("table.count", { count: list.length })
                : t("page.title")
            }
          >
            {agents.data && list.length === 0 ? (
              <div className="p-18">
                <Hint>{t("table.empty")}</Hint>
              </div>
            ) : (
              <TableScroll>
                <Table rowHeight={52}>
                  <thead>
                    <tr>
                      <Th>{t("table.orchestrator")}</Th>
                      <Th className="w-170">{t("table.status")}</Th>
                      <Th className="w-110">{t("table.runtime")}</Th>
                      <Th className="w-230">{t("table.model")}</Th>
                      <Th className="w-70">{t("table.plugins")}</Th>
                      <Th className="w-90">{t("table.bindings")}</Th>
                      <Th className="w-96" />
                    </tr>
                  </thead>
                  <tbody>
                    {!agents.data && <TableSkeletonRows rows={4} columns={7} />}
                    {list.map((agent) => {
                      const fallback = isFallbackAgent(agent, fallbackId);
                      const enabled = agent.status === "enabled";
                      return (
                        <Tr
                          key={agent.id}
                          selected={agent.slug === selectedSlug}
                          detail={
                            agent.slug === selectedSlug ? (
                              <Stack gap={20}>
                                <OrchestratorAdvanced
                                  key={agent.slug}
                                  agent={agent}
                                  isFallback={fallback}
                                  channelTypes={channelTypes}
                                  locked={busy}
                                  run={run}
                                  reload={agents.reload}
                                />
                                {catalog.data && (
                                  <PluginAssignment
                                    key={`${agent.slug}:${JSON.stringify(agent.plugins)}`}
                                    slug={agent.slug}
                                    plugins={agent.plugins}
                                    catalog={catalog.data.items}
                                    isFallback={fallback}
                                    locked={busy}
                                    onSaved={agents.reload}
                                  />
                                )}
                              </Stack>
                            ) : undefined
                          }
                          muted={!enabled}
                          onClick={() =>
                            setSelectedSlug((current) =>
                              current === agent.slug ? null : agent.slug,
                            )
                          }
                        >
                          <Td strong>
                            <div className="flex flex-col gap-2">
                              <span className="inline-flex items-baseline gap-8">
                                <span className="text-14 font-medium text-ink">
                                  {agent.name}
                                </span>
                                {fallback && (
                                  <span className="rounded-keycap border border-line-strong px-6 py-0 text-12 leading-18 text-meta">
                                    {t("table.standard")}
                                  </span>
                                )}
                              </span>
                              <Code size={12} color="meta">
                                {agent.slug}
                              </Code>
                            </div>
                          </Td>
                          <Td>
                            {enabled ? (
                              <Status tone="ok">{t("status.enabled")}</Status>
                            ) : (
                              <Status tone="rest">
                                {t("status.disabled")}
                              </Status>
                            )}
                          </Td>
                          <Td>
                            <Status tone={agent.active ? "neutral" : "rest"}>
                              {t(
                                agent.active
                                  ? "status.active"
                                  : "status.inactive",
                              )}
                            </Status>
                          </Td>
                          <Td>
                            <ModelCell agent={agent} />
                          </Td>
                          <Td>
                            {agent.plugins.filter((p) => p.enabled).length}
                          </Td>
                          <Td>
                            {fallback && agent.bindings.length === 0
                              ? "–"
                              : agent.bindings.length}
                          </Td>
                          <Td>
                            {/* The row selects; its controls must not. */}
                            <div onClick={(event) => event.stopPropagation()}>
                              <RowActions
                                agent={agent}
                                isFallback={fallback}
                                locked={busy}
                                run={run}
                                reload={agents.reload}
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
        </>
      )}
      <CreateOrchestratorModal
        open={creating}
        onClose={() => setCreating(false)}
      />
    </Page>
  );
}
