"use client";

import { useLocale, useTranslations } from "next-intl";

import {
  Button,
  Code,
  ConfirmAction,
  Hint,
  Menu,
  Pane,
  Stack,
  Status,
  Switch,
  Table,
  TableScroll,
  Td,
  TextLink,
  Th,
} from "@/components/ui";
import {
  FACILITATOR_ARCHETYPE,
  type OperatorAgentDto,
} from "@/lib/core/agents";
import { archetypeText } from "@/lib/core/archetypes";

import type { ArchetypeSection } from "./archetype-sections";
import type { FacilitationEngineLoad } from "./facilitator-readiness";
import {
  FacilitationEngineNotice,
  facilitatorHref,
  FacilitatorReadiness,
  useFacilitationEngine,
} from "./facilitator-status";

export type PluginNavLink = { pluginId: string; href: string; label: string };

type RowCallbacks = {
  locked: boolean;
  onToggle: (agent: OperatorAgentDto) => Promise<unknown>;
  onDelete: (agent: OperatorAgentDto) => Promise<unknown>;
};

function AgentRow({
  agent,
  engine,
  deleteBody,
  locked,
  onToggle,
  onDelete,
}: RowCallbacks & {
  agent: OperatorAgentDto;
  /** Only for facilitators: the readiness column. */
  engine: FacilitationEngineLoad | null;
  deleteBody: string;
}) {
  const t = useTranslations("agents_index");
  const enabled = agent.status === "enabled";
  return (
    <tr className={enabled ? undefined : "opacity-[.55]"}>
      <Td strong>
        <Stack gap={2}>
          <span className="text-14 font-medium text-ink">{agent.name}</span>
          <Code size={12} color="meta">
            {agent.slug}
          </Code>
        </Stack>
      </Td>
      <Td>
        <Stack gap={2}>
          <Status tone={enabled ? "ok" : "rest"}>
            {t(enabled ? "archetype.enabled" : "archetype.disabled")}
          </Status>
          <Hint>
            {t(
              agent.active
                ? "archetype.runtime_active"
                : "archetype.runtime_inactive",
            )}
          </Hint>
        </Stack>
      </Td>
      {engine && (
        <Td>
          <FacilitatorReadiness agent={agent} engine={engine} />
        </Td>
      )}
      <Td>
        <div className="flex min-w-0 items-center justify-start gap-8">
          <Switch
            checked={enabled}
            disabled={locked}
            aria-label={t("archetype.toggle", { slug: agent.slug })}
            onChange={() => void onToggle(agent)}
          />
          <ConfirmAction
            level={2}
            tone="warn"
            title={t("archetype.delete_title", { slug: agent.slug })}
            confirmLabel={t("archetype.delete")}
            acknowledgeLabel={t("archetype.delete_acknowledge")}
            onConfirm={() => onDelete(agent)}
            trigger={({ start }) => (
              <Menu
                label={t("archetype.actions", { slug: agent.slug })}
                items={[
                  {
                    label: t("archetype.open"),
                    href: facilitatorHref(agent.slug),
                  },
                  {
                    label: t("archetype.delete"),
                    danger: true,
                    disabled: locked,
                    onSelect: start,
                  },
                ]}
              />
            )}
          >
            {deleteBody}
          </ConfirmAction>
        </div>
      </Td>
    </tr>
  );
}

function AgentsTable({
  agents,
  engine,
  empty,
  deleteBody,
  ...callbacks
}: RowCallbacks & {
  agents: readonly OperatorAgentDto[];
  engine: FacilitationEngineLoad | null;
  empty: string;
  deleteBody: string;
}) {
  const t = useTranslations("agents_index");
  if (agents.length === 0) {
    return (
      <div className="p-18">
        <Hint>{empty}</Hint>
      </div>
    );
  }
  return (
    <TableScroll>
      <Table rowHeight={52}>
        <thead>
          <tr>
            <Th>{t("archetype.col_agent")}</Th>
            <Th className="w-170">{t("archetype.col_status")}</Th>
            {engine && <Th>{t("archetype.col_readiness")}</Th>}
            <Th className="w-96" />
          </tr>
        </thead>
        <tbody>
          {agents.map((agent) => (
            <AgentRow
              key={agent.id}
              agent={agent}
              engine={engine}
              deleteBody={deleteBody}
              {...callbacks}
            />
          ))}
        </tbody>
      </Table>
    </TableScroll>
  );
}

/**
 * #2066: facilitators beside the standard agents. A facilitator gets no
 * plugins, bindings or memory (the kernel refuses them), so its row has
 * none of those columns and the pane says why in one line.
 */
function FacilitatorsPane({
  section,
  pluginNav,
  onCreate,
  ...callbacks
}: RowCallbacks & {
  section: ArchetypeSection;
  pluginNav: readonly PluginNavLink[];
  onCreate: () => void;
}) {
  const t = useTranslations("agents_index");
  const engine = useFacilitationEngine();
  const view =
    engine.phase === "loaded" && engine.status.state === "ready"
      ? pluginNav.find(
          (entry) =>
            engine.status.state === "ready" &&
            entry.pluginId === engine.status.pluginId,
        )
      : undefined;

  return (
    <Pane
      flush
      title={t("facilitator.title", { count: section.agents.length })}
      description={t("facilitator.intro")}
      actions={
        <Button
          size={32}
          icon="plus"
          disabled={callbacks.locked}
          onClick={onCreate}
        >
          {t("facilitator.create")}
        </Button>
      }
    >
      <div className="flex flex-col gap-10 px-18 pt-14 empty:hidden">
        <FacilitationEngineNotice engine={engine} />
        {view && (
          <TextLink href={view.href} icon="arrow-right">
            {t("facilitator.view_link", { label: view.label })}
          </TextLink>
        )}
      </div>
      <AgentsTable
        agents={section.agents}
        engine={engine}
        empty={t("facilitator.empty")}
        deleteBody={t("facilitator.delete_body")}
        {...callbacks}
      />
      <div className="border-t border-line px-18 py-12">
        <Hint>{t("facilitator.omitted")}</Hint>
      </div>
    </Pane>
  );
}

/**
 * #2088: one pane per archetype. Name and description come from the
 * descriptor its plugin registered. An archetype nobody delivers any more
 * keeps its pane, without create.
 */
export function ArchetypePane({
  section,
  pluginNav,
  onCreate,
  ...callbacks
}: RowCallbacks & {
  section: ArchetypeSection;
  pluginNav: readonly PluginNavLink[];
  onCreate: (archetypeId: string, name: string) => void;
}) {
  const t = useTranslations("agents_index");
  const locale = useLocale();
  const { archetype, id } = section;
  const name = archetypeText(archetype?.label, locale) ?? id;

  if (id === FACILITATOR_ARCHETYPE) {
    return (
      <FacilitatorsPane
        section={section}
        pluginNav={pluginNav}
        onCreate={() => onCreate(id, name)}
        {...callbacks}
      />
    );
  }

  const heading = archetypeText(archetype?.label_plural, locale) ?? name;
  const description = archetypeText(archetype?.description, locale);
  const source = archetype
    ? archetype.plugin
      ? t("archetype.delivered_by", { plugin: archetype.plugin.id })
      : t("archetype.delivered_by_kernel")
    : t("archetype.not_delivered", { id });

  return (
    <Pane
      flush
      title={`${heading} (${section.agents.length})`}
      description={[description, source].filter(Boolean).join(" ")}
      actions={
        archetype && (
          <Button
            size={32}
            icon="plus"
            disabled={callbacks.locked}
            onClick={() => onCreate(id, name)}
          >
            {t("archetype.create", { name })}
          </Button>
        )
      }
    >
      <AgentsTable
        agents={section.agents}
        engine={null}
        empty={t("archetype.empty", { name })}
        deleteBody={t("archetype.delete_body")}
        {...callbacks}
      />
    </Pane>
  );
}
