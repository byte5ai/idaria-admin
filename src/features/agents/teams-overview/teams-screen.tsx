"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import {
  Button,
  EmptyState,
  ErrorBlock,
  Page,
  PageHeader,
  Pane,
  SkeletonLines,
} from "@/components/ui";
import {
  listAgentPluginCatalog,
  listOperatorAgents,
  type OperatorAgentDto,
} from "@/lib/core/agents";
import { runtimeUnavailableCause } from "@/lib/core/runtime-readiness";
import { useResource } from "@/lib/use-resource";

import { loadCanvasIdentities } from "../canvas/canvas-api";
import {
  membersOf,
  supportsManyLeads,
  supportsTeams,
  teamsOfAgents,
} from "../canvas/canvas-team-api";
import { CanvasTeamModal } from "../canvas/canvas-team-modal";
import { AddCapabilityModal } from "../capabilities/add-capability-modal";
import { programsFor } from "../create/create-logic";
import { AgentRuntimeSetupState } from "../shared/agent-runtime-setup-state";
import { useErrorText } from "../shared/use-error-text";
import { TeamPane } from "./team-pane";

type Dialog =
  | { kind: "team"; lead?: string }
  | { kind: "capability"; agent: OperatorAgentDto }
  | null;

/** Every team on one page: its lead, its members and what they can do. */
export function TeamsScreen() {
  const t = useTranslations("agent_teams");
  const errorText = useErrorText();
  const agents = useResource(() => listOperatorAgents());
  const catalog = useResource(() => listAgentPluginCatalog());
  const [dialog, setDialog] = useState<Dialog>(null);

  const list = useMemo(() => agents.data?.agents ?? [], [agents.data]);
  // Pictures only decorate: until they are there, and without them, initials.
  const identities = useResource(() => loadCanvasIdentities(list), [list]);
  const relations = useMemo(() => teamsOfAgents(list), [list]);
  const teams = useMemo(
    () =>
      list.flatMap((lead) => {
        const slugs = membersOf(lead.slug, relations);
        const members = list.filter((agent) => slugs.includes(agent.slug));
        return members.length > 0 ? [{ lead, members }] : [];
      }),
    [list, relations],
  );
  const programs = useMemo(
    () =>
      catalog.data
        ? programsFor(catalog.data.items, null, null)
        : catalog.error !== undefined
          ? null
          : undefined,
    [catalog.data, catalog.error],
  );
  const defaultId = agents.data?.default_agent_id ?? null;
  const defaultSlug =
    list.find((agent) => agent.id === defaultId)?.slug ?? null;

  const setupCause = agents.error
    ? runtimeUnavailableCause(agents.error)
    : null;
  const create = (
    <Button
      variant="primary"
      icon="plus"
      onClick={() => setDialog({ kind: "team" })}
    >
      {t("button.create")}
    </Button>
  );
  const header = (
    <PageHeader
      title={t("page.title")}
      breadcrumbs={[
        { label: t("page.agents") },
        { label: t("page.title"), href: "/agents/teams" },
      ]}
      description={t("page.description")}
      actions={setupCause === null && teams.length > 0 && create}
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

  function content() {
    if (!agents.data) {
      return agents.error !== undefined ? (
        <ErrorBlock
          title={t("page.load_error")}
          error={agents.error}
          onRetry={() => void agents.reload()}
        />
      ) : (
        <Pane>
          <SkeletonLines />
        </Pane>
      );
    }
    if (list.length === 0) {
      return (
        <EmptyState
          message={t("empty.no_agents")}
          action={
            <Button variant="primary" icon="plus" href="/agents/new">
              {t("button.create_agent")}
            </Button>
          }
        />
      );
    }
    // An older kernel has no team routes, so nothing is offered there.
    if (!supportsTeams(list)) {
      return <EmptyState message={t("empty.unsupported")} />;
    }
    if (teams.length === 0) {
      return <EmptyState message={t("empty.no_teams")} action={create} />;
    }
    return teams.map(({ lead, members }) => (
      <TeamPane
        key={lead.slug}
        lead={lead}
        members={members}
        programs={programs}
        avatarOf={(slug) => identities.data?.bySlug.get(slug)?.avatarUrl}
        onAddMember={() => setDialog({ kind: "team", lead: lead.slug })}
        onAddCapability={(agent) => setDialog({ kind: "capability", agent })}
        onChanged={agents.reload}
      />
    ));
  }

  return (
    <Page>
      {header}
      {content()}
      {dialog?.kind === "team" && (
        <CanvasTeamModal
          lead={dialog.lead}
          manyLeads={supportsManyLeads(list)}
          agents={list}
          teams={relations}
          defaultSlug={defaultSlug}
          errorText={errorText}
          onSaved={agents.reload}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "capability" && (
        <AddCapabilityModal
          // After a write the modal sees the agent as it is now.
          agent={
            list.find((agent) => agent.slug === dialog.agent.slug) ??
            dialog.agent
          }
          onChanged={agents.reload}
          onClose={() => setDialog(null)}
        />
      )}
    </Page>
  );
}
