"use client";

import { notFound, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  ConfirmAction,
  ErrorBlock,
  Field,
  Menu,
  Modal,
  Page,
  PageHeader,
  Skeleton,
  Stack,
  Status,
  Tabs,
  TextArea,
  TextInput,
} from "@/components/ui";
import {
  deleteOperatorAgent,
  drainAgentSessions,
  getAgentGrants,
  killAgentSessions,
  listOperatorAgents,
  type OperatorAgentDto,
  patchOperatorAgent,
} from "@/lib/core/agents";
import { runtimeUnavailableCause } from "@/lib/core/runtime-readiness";
import { useResource } from "@/lib/use-resource";

import { isFallbackAgent } from "../shared/agent-format";
import { OrchestratorSetupState } from "../shared/orchestrator-setup-state";
import { DETAIL_TABS, type DetailTab } from "./detail-tabs";
import { IdentityTab } from "./identity-tab";
import { MemoryTab } from "./memory-tab";
import { ModelTab } from "./model-tab";
import { PeersTab } from "./peers-tab";
import { PluginsTab } from "./plugins-tab";
import { TeamsTab } from "./teams-tab";
import { ToolsTab } from "./tools-tab";

function RenameModal({
  agent,
  onClose,
  onSaved,
}: {
  agent: OperatorAgentDto;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const t = useTranslations("orchestrators");
  const [name, setName] = useState(agent.name);
  const [description, setDescription] = useState(agent.description ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);

  async function save() {
    setBusy(true);
    setError(undefined);
    await patchOperatorAgent(agent.slug, {
      name: name.trim(),
      description: description.trim() || null,
    })
      .then(async () => {
        await onSaved();
        onClose();
      })
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  }

  return (
    <Modal
      open
      onClose={busy ? undefined : onClose}
      title={t("rename.title")}
      width={520}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {t("button.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={!name.trim()}
            loading={busy}
            onClick={() => void save()}
          >
            {t("button.save")}
          </Button>
        </>
      }
    >
      <Stack>
        <Field label={t("create.name")} required>
          <TextInput
            maxLength={120}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label={t("create.description")} qualifier={t("label.optional")}>
          <TextArea
            rows={3}
            maxLength={2000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        {error !== undefined && <ErrorBlock error={error} />}
      </Stack>
    </Modal>
  );
}

function HeaderActions({
  agent,
  isFallback,
  reload,
  onError,
  onRename,
}: {
  agent: OperatorAgentDto;
  isFallback: boolean;
  reload: () => Promise<void>;
  onError: (cause: unknown) => void;
  onRename: () => void;
}) {
  const t = useTranslations("orchestrators");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const enabled = agent.status === "enabled";

  async function run(op: () => Promise<unknown>) {
    setBusy(true);
    onError(undefined);
    await op()
      .then(() => reload())
      .catch(onError);
    setBusy(false);
  }

  return (
    <>
      <Button
        icon="chat"
        href={`/workbench/chat?agent=${encodeURIComponent(agent.slug)}`}
      >
        {t("button.debug_chat")}
      </Button>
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
              deleteOperatorAgent(agent.slug).then(() =>
                router.push("/agents/orchestrators"),
              )
            }
            trigger={({ start: startDelete }) => (
              <Menu
                label={t("button.more")}
                items={[
                  { label: t("rename.action"), onSelect: onRename },
                  ...(isFallback
                    ? []
                    : [
                        {
                          label: t(
                            enabled ? "button.disable" : "button.enable",
                          ),
                          disabled: busy,
                          onSelect: () =>
                            void run(() =>
                              patchOperatorAgent(agent.slug, {
                                status: enabled ? "disabled" : "enabled",
                              }),
                            ),
                        },
                      ]),
                  {
                    label: t("button.drain"),
                    disabled: busy,
                    onSelect: () =>
                      void run(() => drainAgentSessions(agent.slug)),
                  },
                  {
                    label: t("button.kill"),
                    danger: true,
                    disabled: busy,
                    onSelect: startKill,
                  },
                  ...(isFallback
                    ? []
                    : [
                        {
                          label: t("button.delete"),
                          danger: true,
                          disabled: busy,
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
    </>
  );
}

export function OrchestratorDetail({
  slug,
  initialTab,
}: {
  slug: string;
  initialTab: DetailTab;
}) {
  const t = useTranslations("orchestrators");
  const agents = useResource(() => listOperatorAgents(), []);
  const grants = useResource(() => getAgentGrants(slug), [slug]);
  const [tab, setTab] = useState(initialTab);
  const [renaming, setRenaming] = useState(false);
  const [actionError, setActionError] = useState<unknown>(undefined);

  const crumbs = [
    { label: t("page.agents") },
    { label: t("page.title"), href: "/agents/orchestrators" },
    { label: slug },
  ];

  const setupCause = agents.error
    ? runtimeUnavailableCause(agents.error)
    : null;
  if (setupCause !== null) {
    return (
      <Page>
        <PageHeader title={slug} breadcrumbs={crumbs} />
        <OrchestratorSetupState cause={setupCause} />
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

  const fallback = isFallbackAgent(agent, agents.data.fallback_agent_id);
  const enabled = agent.status === "enabled";

  function changeTab(next: DetailTab) {
    setTab(next);
    // A tab is no navigation: only the URL follows, the page is not re-fetched.
    const url = new URL(window.location.href);
    if (next === "identity") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url);
  }

  return (
    <Page>
      <div className="flex flex-col gap-10">
        <PageHeader
          title={agent.name}
          breadcrumbs={crumbs}
          actions={
            <HeaderActions
              agent={agent}
              isFallback={fallback}
              reload={agents.reload}
              onError={setActionError}
              onRename={() => setRenaming(true)}
            />
          }
        />
        <div className="flex flex-wrap items-center gap-18">
          <Code size={13}>{agent.slug}</Code>
          <Status tone={enabled ? "ok" : "rest"}>
            {t(enabled ? "status.enabled" : "status.disabled")}
          </Status>
          <Status tone={agent.active ? "ok" : "rest"}>
            {t(
              agent.active
                ? "status.runtime_active"
                : "status.runtime_inactive",
            )}
          </Status>
          <span className="text-13 text-meta">
            {t("header.privacy_full", { profile: agent.privacy_profile })}
          </span>
          <span className="text-13 text-meta">
            {t("header.id")}{" "}
            <Code size={12} color="text">
              {agent.id}
            </Code>
          </span>
        </div>
      </div>
      {actionError !== undefined && <ErrorBlock error={actionError} />}
      <Tabs
        aria-label={t("detail_tab.aria")}
        value={tab}
        onChange={changeTab}
        items={DETAIL_TABS.map((value) => ({
          value,
          label: t(`detail_tab.${value}`),
          count:
            value === "tools" ? grants.data?.tool_grants.length : undefined,
        }))}
      />
      {tab === "identity" && <IdentityTab slug={slug} />}
      {tab === "model" && <ModelTab slug={slug} />}
      {tab === "peers" && <PeersTab slug={slug} />}
      {tab === "teams" && <TeamsTab slug={slug} />}
      {tab === "plugins" && <PluginsTab slug={slug} />}
      {tab === "tools" && <ToolsTab slug={slug} />}
      {tab === "memory" && <MemoryTab slug={slug} />}
      {renaming && (
        <RenameModal
          agent={agent}
          onClose={() => setRenaming(false)}
          onSaved={agents.reload}
        />
      )}
    </Page>
  );
}
