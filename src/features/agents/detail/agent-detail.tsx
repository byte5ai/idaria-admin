"use client";

import { notFound } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  ErrorBlock,
  Fact,
  FactGrid,
  Modal,
  Page,
  PageHeader,
  Segmented,
  Skeleton,
  Stack,
  Status,
  Tabs,
  TextLink,
} from "@/components/ui";
import { Disclosure } from "@/features/workbench/disclosure";
import { reachesAnybody } from "@/lib/core/agent-availability";
import {
  isFacilitatorAgent,
  listOperatorAgents,
  type OperatorAgentDto,
} from "@/lib/core/agents";
import { runtimeUnavailableCause } from "@/lib/core/runtime-readiness";
import { useResource } from "@/lib/use-resource";

import { CapabilitiesTab } from "../capabilities/capabilities-tab";
import { AgentRuntimeSetupState } from "../shared/agent-runtime-setup-state";
import { AgentStatus } from "../shared/agent-status";
import { AutoMemoryPane } from "./auto-memory-pane";
import { AvailabilityTab } from "./availability-tab";
import { ChannelBindingsPane } from "./channel-bindings-pane";
import { ChannelsTab } from "./channels-tab";
import { HeaderActions, RenameModal } from "./detail-header-actions";
import {
  type DetailTab,
  groupOf,
  resolveTab,
  TAB_GROUPS,
  type TabGroup,
  tabsFor,
} from "./detail-tabs";
import { FacilitatorBody } from "./facilitator-body";
import { IdentityTab } from "./identity-tab";
import { MemoryScopes } from "./memory-scopes";
import { MemoryTab } from "./memory-tab";
import { ModelTab } from "./model-tab";
import { PeersTab } from "./peers-tab";
import { TemplateExportModal } from "./template-export-modal";
import { UnsavedChangesContext, useUnsavedTracker } from "./unsaved-guard";
import { WorkTab } from "./work-tab";

/** Tabs whose label lives in the `agent_detail` catalogue. */
const DETAIL_LABELS: ReadonlySet<DetailTab> = new Set([
  "availability",
  "teams",
  "work",
  "engine",
  "moderation",
]);

function StandardPanel({
  agent,
  tab,
  onOpenTab,
  reloadAgent,
}: {
  agent: OperatorAgentDto;
  tab: DetailTab;
  onOpenTab: (tab: DetailTab) => void;
  reloadAgent: () => Promise<void>;
}) {
  const slug = agent.slug;
  if (tab === "identity") return <IdentityTab slug={slug} />;
  if (tab === "availability") {
    return (
      <AvailabilityTab
        slug={slug}
        name={agent.name}
        availability={agent.availability}
        reloadAgent={reloadAgent}
      />
    );
  }
  if (tab === "model") return <ModelTab slug={slug} />;
  if (tab === "peers")
    return <PeersTab slug={slug} name={agent.name} onOpenTab={onOpenTab} />;
  if (tab === "teams") {
    return (
      <Stack gap={24}>
        <ChannelBindingsPane agent={agent} onSaved={reloadAgent} />
        <ChannelsTab slug={slug} />
      </Stack>
    );
  }
  if (tab === "plugins") {
    return <CapabilitiesTab agent={agent} reloadAgent={reloadAgent} />;
  }
  if (tab === "work") return <WorkTab slug={slug} />;
  if (tab === "memory") {
    return (
      <Stack gap={24}>
        <MemoryTab slug={slug} />
        <AutoMemoryPane slug={slug} />
        <MemoryScopes scopes={agent.memory_scope} />
      </Stack>
    );
  }
  return null;
}

export function AgentDetail({
  slug,
  initialTab,
}: {
  slug: string;
  initialTab: DetailTab;
}) {
  const t = useTranslations("agents");
  const tDetail = useTranslations("agent_detail");
  const agents = useResource(() => listOperatorAgents(), []);
  const [tab, setTab] = useState(initialTab);
  const [renaming, setRenaming] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [actionError, setActionError] = useState<unknown>(undefined);
  const unsaved = useUnsavedTracker();
  const [pendingTab, setPendingTab] = useState<DetailTab | null>(null);

  const crumbs = [
    { label: t("page.agents") },
    { label: t("page.title"), href: "/agents/all" },
    { label: slug },
  ];

  const setupCause = agents.error
    ? runtimeUnavailableCause(agents.error)
    : null;
  if (setupCause !== null) {
    return (
      <Page>
        <PageHeader title={slug} breadcrumbs={crumbs} />
        <AgentRuntimeSetupState cause={setupCause} />
      </Page>
    );
  }
  if (agents.error !== undefined && !agents.data) {
    return (
      <Page>
        <PageHeader title={slug} breadcrumbs={crumbs} />
        <ErrorBlock
          title={t("page.load_error")}
          error={agents.error}
          onRetry={() => void agents.reload()}
        />
      </Page>
    );
  }
  if (!agents.data) {
    return (
      <Page>
        <PageHeader title={slug} breadcrumbs={crumbs} />
        <Skeleton height={420} />
      </Page>
    );
  }

  const agent = agents.data.agents.find((item) => item.slug === slug);
  if (!agent) notFound();

  const facilitator = isFacilitatorAgent(agent);
  const tabs = tabsFor(facilitator);
  const current = resolveTab(tab, tabs);
  const reachesNobody =
    !facilitator &&
    agent.availability !== undefined &&
    !reachesAnybody(agent.availability);

  function changeTab(next: DetailTab) {
    unsaved.clear();
    setTab(next);
    // A tab is no navigation: only the URL follows, the page is not re-fetched.
    const url = new URL(window.location.href);
    if (next === "identity") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url);
  }

  /** Leaving a tab with unsaved input asks first: its edits go with it. */
  function requestTab(next: DetailTab) {
    if (next === current) return;
    if (unsaved.hasUnsaved()) {
      setPendingTab(next);
      return;
    }
    changeTab(next);
  }

  const labelOf = (value: DetailTab) =>
    DETAIL_LABELS.has(value)
      ? tDetail(`tab.${value}`)
      : t(`detail_tab.${value}`);
  const group = groupOf(current);

  const tabBar = facilitator ? (
    <Tabs
      aria-label={t("detail_tab.aria")}
      value={current}
      onChange={requestTab}
      items={tabs.map((value) => ({ value, label: labelOf(value) }))}
    />
  ) : (
    <>
      <Tabs<TabGroup["id"]>
        aria-label={t("detail_tab.aria")}
        value={group.id}
        onChange={(id) => {
          const next = TAB_GROUPS.find((item) => item.id === id);
          if (next && next.id !== group.id) requestTab(next.tabs[0]);
        }}
        items={TAB_GROUPS.map(({ id }) => ({
          value: id,
          label: tDetail(`group.${id}`),
        }))}
      />
      {group.tabs.length > 1 && (
        <Segmented<DetailTab>
          aria-label={tDetail(`group.${group.id}`)}
          value={current}
          onChange={requestTab}
          options={group.tabs.map((value) => ({
            value,
            label: labelOf(value),
          }))}
        />
      )}
    </>
  );

  return (
    <Page>
      <div className="flex flex-col gap-10">
        <PageHeader
          title={agent.name}
          description={agent.description ?? undefined}
          breadcrumbs={crumbs}
          actions={
            <HeaderActions
              agent={agent}
              reload={agents.reload}
              onError={setActionError}
              onRename={() => setRenaming(true)}
              onExport={() => setExporting(true)}
            />
          }
        />
        <div className="flex flex-wrap items-center gap-18">
          <AgentStatus agent={agent} />
          {facilitator && (
            <span className="text-13 text-meta">
              {tDetail("facilitator.kind")}
            </span>
          )}
          {reachesNobody && (
            <span className="flex items-center gap-8">
              <Status tone="warn">
                {tDetail("availability.header_nobody")}
              </Status>
              <TextLink onClick={() => requestTab("availability")}>
                {tDetail("availability.header_fix")}
              </TextLink>
            </span>
          )}
        </div>
      </div>
      {actionError !== undefined && <ErrorBlock error={actionError} />}
      <UnsavedChangesContext.Provider value={unsaved.report}>
        {facilitator ? (
          <FacilitatorBody
            agent={agent}
            tab={current}
            tabBar={tabBar}
            onOpenTab={requestTab}
            reloadAgent={agents.reload}
          />
        ) : (
          <>
            {tabBar}
            <StandardPanel
              agent={agent}
              tab={current}
              onOpenTab={requestTab}
              reloadAgent={agents.reload}
            />
          </>
        )}
      </UnsavedChangesContext.Provider>
      {(facilitator || group.id === "advanced") && (
        <Disclosure label={tDetail("technical.title")}>
          <FactGrid columns={3}>
            <Fact label={tDetail("technical.slug")}>
              <Code color="text">{agent.slug}</Code>
            </Fact>
            <Fact label={t("header.id")}>
              <Code color="text">{agent.id}</Code>
            </Fact>
            <Fact label={tDetail("technical.privacy")}>
              {t("header.privacy", { profile: agent.privacy_profile })}
            </Fact>
          </FactGrid>
        </Disclosure>
      )}
      {renaming && (
        <RenameModal
          agent={agent}
          onClose={() => setRenaming(false)}
          onSaved={agents.reload}
        />
      )}
      {(pendingTab !== null || unsaved.pendingHref !== null) && (
        <Modal
          open
          tone="warn"
          title={tDetail("unsaved.title")}
          onClose={() => {
            setPendingTab(null);
            unsaved.stay();
          }}
          footer={
            <>
              <Button
                variant="ghost"
                onClick={() => {
                  setPendingTab(null);
                  unsaved.stay();
                }}
              >
                {tDetail("unsaved.stay")}
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  if (pendingTab !== null) changeTab(pendingTab);
                  setPendingTab(null);
                  unsaved.leave();
                }}
              >
                {tDetail(
                  pendingTab !== null ? "unsaved.leave" : "unsaved.leave_page",
                )}
              </Button>
            </>
          }
        >
          <span className="text-14 leading-[1.5] text-text">
            {tDetail(
              pendingTab !== null ? "unsaved.body" : "unsaved.body_page",
            )}
          </span>
        </Modal>
      )}
      {exporting && (
        <TemplateExportModal slug={slug} onClose={() => setExporting(false)} />
      )}
    </Page>
  );
}
