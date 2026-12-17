"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import {
  Button,
  ErrorBlock,
  Hint,
  InlineNotice,
  Mono,
  Pane,
  Row,
  Skeleton,
  Stack,
} from "@/components/ui";
import { Disclosure } from "@/features/workbench/disclosure";
import {
  listAgentPluginCatalog,
  type OperatorAgentDto,
  type PluginCatalogEntryDto,
  replaceAgentPlugins,
  toggleAgentPlugin,
} from "@/lib/core/agents";
import { listStorePlugins } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { ConnectSystemModal } from "../connect-system/connect-system-modal";
import { type Program, programsFor } from "../create/create-logic";
import { CredentialGrantsPane } from "../detail/credential-grants-pane";
import { pluginDependencies } from "../detail/plugin-dependency";
import { ToolsTab } from "../detail/tools-tab";
import { UploadIngestOffer } from "../detail/upload-ingest-offer";
import { WorkingModesPane } from "../detail/working-modes-pane";
import { useErrorText } from "../shared/use-error-text";
import { AddCapabilityModal } from "./add-capability-modal";
import { isBuiltIn } from "./capability-name";
import { CapabilityRow } from "./capability-row";

/** The plugins an agent holds. Every change is written at once. */
function HeldPlugins({
  agent,
  catalog,
  reloadAgent,
}: {
  agent: OperatorAgentDto;
  catalog: readonly PluginCatalogEntryDto[];
  reloadAgent: () => Promise<void>;
}) {
  const t = useTranslations("agent_capabilities");
  const errorText = useErrorText();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(undefined);
  const [connecting, setConnecting] = useState<string | null>(null);
  // Readiness comes from the store; without it a parent the instance has is
  // shown as installed, without a connection state.
  const store = useResource(() => listStorePlugins(), []);
  const storeById = useMemo(
    () =>
      store.data
        ? new Map(store.data.items.map((item) => [item.id, item]))
        : null,
    [store.data],
  );
  const byId = new Map(catalog.map((entry) => [entry.id, entry]));
  const held = agent.plugins.filter((item) => item.enabled);
  const heldIds = new Set(held.map((item) => item.id));
  const programs = programsFor(catalog, null, null);
  const programIds = new Set(programs.map((program) => program.id));
  const mine = programs.filter((program) => heldIds.has(program.id));
  const systems = mine.filter((program) => !isBuiltIn(program.id));
  const builtIn = mine.filter((program) => isBuiltIn(program.id));
  const modules = catalog
    .filter((entry) => heldIds.has(entry.id) && !programIds.has(entry.id))
    .map((entry) => ({
      id: entry.id,
      name: entry.name,
      further: true,
      recommended: false,
    }));
  const orphans = agent.plugins.filter((item) => !byId.has(item.id));
  // ADR-0433 — plugins that read files only while the agent's model does not.
  const needIngestOff = held
    .filter(
      (item) =>
        storeById?.get(item.id)?.permissions_summary.turn_uploads
          ?.requires_upload_ingest_off === true,
    )
    .map((item) => byId.get(item.id)?.name ?? item.id);

  async function write(id: string, op: () => Promise<unknown>) {
    setBusy(id);
    setError(undefined);
    await op()
      .then(() => reloadAgent())
      .catch((cause: unknown) => setError(cause));
    setBusy(null);
  }

  // Off, not deleted: what is stored for the plugin survives a second thought.
  const remove = (id: string) =>
    write(id, () => toggleAgentPlugin(agent.slug, id, false));
  // The toggle needs a package; a row without one goes by replacing the set.
  const removeOrphan = (id: string) =>
    write(id, () =>
      replaceAgentPlugins(
        agent.slug,
        agent.plugins
          .filter((item) => item.id !== id)
          .map(({ id: pluginId, enabled, config }) => ({
            id: pluginId,
            enabled,
            config,
          })),
      ),
    );

  const list = (rows: readonly Program[]) => (
    <ul className="m-0 flex list-none flex-col p-0">
      {rows.map((program) => {
        const entry = byId.get(program.id);
        return entry ? (
          <CapabilityRow
            key={program.id}
            program={program}
            entry={entry}
            dependencies={pluginDependencies(entry.depends_on, byId, storeById)}
            inactive={agent.reach?.instance_default === true}
            busy={busy === program.id}
            disabled={busy !== null}
            onRemove={() => void remove(program.id)}
            onConnect={setConnecting}
          />
        ) : null;
      })}
    </ul>
  );

  return (
    <Stack gap={16}>
      {connecting && (
        <ConnectSystemModal
          pluginId={connecting}
          onChanged={() => void store.reload()}
          onClose={() => setConnecting(null)}
        />
      )}
      {error !== undefined && (
        <ErrorBlock error={error} what={errorText(error)} />
      )}
      {mine.length === 0 && orphans.length === 0 && (
        <Pane pad={20}>
          <Hint>{t("list.empty", { name: agent.name })}</Hint>
        </Pane>
      )}
      {systems.length > 0 && (
        <Pane flush title={t("section.systems")}>
          {list(systems)}
        </Pane>
      )}
      {builtIn.length > 0 && (
        <Pane flush title={t("section.built_in")}>
          {list(builtIn)}
        </Pane>
      )}
      {orphans.length > 0 && (
        <InlineNotice tone="warn" title={t("list.missing")}>
          {orphans.map((item) => (
            <Row key={item.id}>
              <Mono size={13} color="text">
                {item.id}
              </Mono>
              <Button
                size={32}
                variant="ghost"
                aria-label={t("list.remove_aria", { capability: item.id })}
                loading={busy === item.id}
                disabled={busy !== null}
                onClick={() => void removeOrphan(item.id)}
              >
                {t("button.remove")}
              </Button>
            </Row>
          ))}
        </InlineNotice>
      )}
      <UploadIngestOffer slug={agent.slug} plugins={needIngestOff} />
      {modules.length > 0 && (
        <Disclosure label={t("section.modules", { count: modules.length })}>
          <Pane flush>{list(modules)}</Pane>
        </Disclosure>
      )}
    </Stack>
  );
}

/**
 * Everything the agent can do, in one place: plugins, built-in capabilities,
 * MCP servers and working modes. What is given here is given to this agent;
 * installing and connecting stays a matter of the instance.
 */
export function CapabilitiesTab({
  agent,
  reloadAgent,
}: {
  agent: OperatorAgentDto;
  reloadAgent: () => Promise<void>;
}) {
  const t = useTranslations("agent_capabilities");
  const tAgents = useTranslations("agents");
  const [adding, setAdding] = useState(false);
  const catalog = useResource(() => listAgentPluginCatalog(), []);

  return (
    <Stack gap={24}>
      <Stack gap={16}>
        <Row>
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
            {t("button.add")}
          </Button>
        </Row>
        {agent.reach?.instance_default === true && (
          <InlineNotice
            tone="info"
            title={tAgents("plugin.instance_default_title")}
          >
            {tAgents("plugin.instance_default_hint")}
          </InlineNotice>
        )}
        {catalog.data ? (
          <HeldPlugins
            agent={agent}
            catalog={catalog.data.items}
            reloadAgent={reloadAgent}
          />
        ) : catalog.error !== undefined ? (
          <InlineNotice
            tone="warn"
            title={tAgents("page.catalog_error")}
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
        ) : (
          <Skeleton height={260} />
        )}
      </Stack>
      <WorkingModesPane slug={agent.slug} />
      <ToolsTab slug={agent.slug} />
      <Disclosure label={t("section.credentials")}>
        <CredentialGrantsPane
          slug={agent.slug}
          onChanged={() => void reloadAgent()}
        />
      </Disclosure>
      {adding && (
        <AddCapabilityModal
          agent={agent}
          onChanged={async () => {
            await Promise.all([catalog.reload(), reloadAgent()]);
          }}
          onClose={() => {
            setAdding(false);
            // Something may have been installed without being given.
            void catalog.reload();
          }}
        />
      )}
    </Stack>
  );
}
