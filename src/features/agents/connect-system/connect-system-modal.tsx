"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ErrorBlock,
  Hint,
  InlineNotice,
  KeyValueRow,
  Modal,
  SkeletonLines,
  Stack,
  Status,
  TextLink,
} from "@/components/ui";
import { InstallFlow } from "@/features/plugins/install-flow";
import { ActivationNotice, OkNotice } from "@/features/plugins/plugin-text";
import {
  type ConnectionResult,
  pluginHref,
  verifyPluginConnection,
} from "@/features/plugins/plugins-api";
import { SetupFieldsPane } from "@/features/plugins/setup-fields-pane";
import {
  getStorePlugin,
  listInstalledSecretKeys,
  listStorePlugins,
} from "@/lib/core/api";
import { pickLocalized } from "@/lib/core/localized";
import type { Plugin } from "@/lib/core/store-types";
import { useResource } from "@/lib/use-resource";

import {
  pluginDependencies,
  type PluginDependency,
} from "../detail/plugin-dependency";
import { PluginDependencyLines } from "../detail/plugin-dependency-lines";
import {
  connectStage,
  storedEntries,
  toolAccess,
} from "./connect-system-logic";

const VERDICT_TONE = {
  rejected: "down",
  inconclusive: "warn",
  no_probe: "info",
  failed: "down",
  not_active: "warn",
  not_installed: "warn",
} as const;

/** The check a plugin offers itself; the answer is the plugin's, not ours. */
function ConnectionCheck({
  pluginId,
  onChecked,
}: {
  pluginId: string;
  onChecked: () => void;
}) {
  const t = useTranslations("agent_connect");
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<ConnectionResult | null>(null);
  const check = async () => {
    setChecking(true);
    setResult(null);
    const answer = await verifyPluginConnection(pluginId);
    setResult(answer);
    if (answer.verdict === "connected" || answer.verdict === "rejected")
      onChecked();
    setChecking(false);
  };
  return (
    <Stack gap={8}>
      <div>
        <Button
          disabled={
            checking ||
            result?.verdict === "not_installed" ||
            result?.verdict === "not_active"
          }
          onClick={() => void check()}
        >
          {t(checking ? "check.running" : "check.button")}
        </Button>
      </div>
      {result?.verdict === "connected" && (
        <OkNotice title={t("check.connected")} />
      )}
      {result && result.verdict !== "connected" && (
        <InlineNotice
          tone={VERDICT_TONE[result.verdict]}
          title={t(`check.${result.verdict}`)}
        >
          {result.detail ?? undefined}
        </InlineNotice>
      )}
    </Stack>
  );
}

/** What the system is connected with: plain values, and that a secret is stored. */
function ConnectedWith({
  plugin,
  parents,
}: {
  plugin: Plugin;
  /** Names of the systems this one works through. */
  parents: readonly string[];
}) {
  const t = useTranslations("agent_connect");
  const locale = useLocale();
  const stored = useResource(
    () => listInstalledSecretKeys(plugin.id),
    [plugin.id],
  );
  if (stored.loading && !stored.data) return <SkeletonLines />;
  if (!stored.data) return <Hint>{t("connected.unknown")}</Hint>;
  const entries = storedEntries(stored.data, plugin.setup_fields);
  if (entries.length === 0) {
    // A package that works through another system holds no credentials of
    // its own: they are the parent's.
    return (
      <Hint>
        {parents.length > 0
          ? t("connected.nothing_via", {
              name: plugin.name,
              parents: parents.join(", "),
            })
          : t("connected.nothing")}
      </Hint>
    );
  }
  const rows = (essential: boolean) =>
    entries
      .filter((entry) => entry.essential === essential)
      .map((entry) => (
        <KeyValueRow
          key={entry.key}
          label={pickLocalized(entry.field?.label, locale) ?? entry.key}
        >
          {entry.value ?? t("connected.secret_stored")}
        </KeyValueRow>
      ));
  const more = entries.filter((entry) => !entry.essential).length;
  return (
    <div>
      {rows(true)}
      {more > 0 && (
        <details className="mt-8">
          <summary className="cursor-pointer text-13 text-meta">
            {t("connected.more", { count: more })}
          </summary>
          {rows(false)}
        </details>
      )}
    </div>
  );
}

/**
 * What the agents get with this system. The kernel knows one connection per
 * system and grants a system as a whole, and this says so instead of offering
 * a choice that would change nothing.
 */
function AgentAccess({
  plugin,
  agents,
  parents,
}: {
  plugin: Plugin;
  agents: readonly string[];
  parents: readonly string[];
}) {
  const t = useTranslations("agent_connect");
  const tools = toolAccess(plugin);
  const writes = tools.filter((tool) => tool.effect === "write");
  return (
    <Stack gap={8}>
      <span className="text-13 font-medium text-ink">{t("access.title")}</span>
      {agents.length > 0 && (
        <span className="text-13 text-text">
          {t("access.agents", { agents: agents.join(", ") })}
        </span>
      )}
      <InlineNotice tone="info" title={t("access.shared_title")}>
        {parents.length > 0
          ? t("access.shared_body_via", {
              name: plugin.name,
              parents: parents.join(", "),
            })
          : t("access.shared_body", { name: plugin.name })}
      </InlineNotice>
      {tools.length === 0 ? (
        <Hint>{t("access.tools_unknown")}</Hint>
      ) : (
        <>
          <Hint>
            {t("access.tools_summary", {
              count: tools.length,
              writes: writes.length,
            })}
          </Hint>
          <ul className="m-0 flex list-none flex-col p-0">
            {tools.map((tool) => (
              <li
                key={tool.tool}
                className="flex justify-between gap-16 border-b border-line py-6 text-13 text-text"
              >
                <span className="min-w-0 font-mono break-all">{tool.tool}</span>
                <Status tone={tool.effect === "write" ? "warn" : "neutral"}>
                  {t.has(`access.effect.${tool.effect}`)
                    ? t(`access.effect.${tool.effect}`)
                    : tool.effect}
                </Status>
              </li>
            ))}
          </ul>
        </>
      )}
    </Stack>
  );
}

function SetupNotice({ plugin }: { plugin: Plugin }) {
  const t = useTranslations("agent_connect");
  const readiness = plugin.readiness;
  if (readiness?.state === "errored") {
    return (
      <ActivationNotice
        code={readiness.error_code}
        detail={readiness.error_detail ?? null}
      />
    );
  }
  if (readiness?.state === "awaiting_llm") {
    return (
      <InlineNotice
        tone="warn"
        title={t("setup.awaiting_llm")}
        actions={
          <TextLink href="/system/llm" icon="arrow-right">
            {t("setup.to_llm")}
          </TextLink>
        }
      />
    );
  }
  return (
    <InlineNotice
      tone={readiness?.state === "connection_failed" ? "down" : "warn"}
      title={t(
        readiness?.state === "connection_failed"
          ? "setup.connection_failed"
          : "setup.config_required",
        { count: readiness?.missing_fields.length ?? 0 },
      )}
    />
  );
}

/**
 * The one way to connect a system: install the package, fill its setup,
 * check the connection. Opened from a workforce plan (with the agents that
 * get the system) and from a system on the canvas. Nothing here is specific
 * to a plugin: it reads what manifest and kernel say. Closing it at any point
 * is fine; it opens again where the system stands.
 */
export function ConnectSystemModal({
  pluginId,
  agents = [],
  onChanged,
  onClose,
}: {
  pluginId: string;
  /** Names of the agents that get the system, for a plan. */
  agents?: readonly string[];
  /** The system was installed or its setup saved. */
  onChanged: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("agent_connect");
  const locale = useLocale();
  // The system on show: the one asked for, or one it works through.
  const [shown, setShown] = useState(pluginId);
  const detail = useResource(() => getStorePlugin(shown), [shown]);
  // Readiness of the systems this one works through.
  const store = useResource(() => listStorePlugins(), []);
  const [installing, setInstalling] = useState(false);
  const [editing, setEditing] = useState(false);
  const plugin = detail.data?.plugin;
  const dependencies: PluginDependency[] = plugin
    ? pluginDependencies(
        plugin.depends_on ?? [],
        new Map(),
        store.data
          ? new Map(store.data.items.map((item) => [item.id, item]))
          : null,
      )
    : [];
  const parents = dependencies.map((dependency) => dependency.name);
  const show = (id: string) => {
    setEditing(false);
    setShown(id);
  };
  const changed = () => {
    onChanged();
    void detail.reload();
    void store.reload();
  };

  if (plugin && installing) {
    // The store's own install, with its checks and confirmations.
    return (
      <InstallFlow
        plugin={plugin}
        onDone={() => {
          setInstalling(false);
          changed();
        }}
      />
    );
  }

  const stage = plugin ? connectStage(plugin) : null;
  return (
    <Modal
      open
      width={640}
      onClose={onClose}
      title={t("title", { name: plugin?.name ?? pluginId })}
      description={stage ? t(`stage.${stage}`) : undefined}
      footer={
        <>
          {plugin && (
            <TextLink href={pluginHref(plugin.id)} icon="arrow-right">
              {t("open_plugin")}
            </TextLink>
          )}
          <span className="flex-1" />
          <Button
            variant={stage === "connected" ? "primary" : "ghost"}
            onClick={onClose}
          >
            {t(stage === "connected" ? "button.done" : "button.later")}
          </Button>
        </>
      }
    >
      <Stack gap={16}>
        {detail.error !== undefined && !plugin && (
          <ErrorBlock error={detail.error} what={t("load_failed")} />
        )}
        {!plugin && detail.loading && <SkeletonLines />}
        {shown !== pluginId && (
          <div>
            <TextLink onClick={() => show(pluginId)}>{t("back")}</TextLink>
          </div>
        )}
        {plugin && dependencies.length > 0 && store.data && (
          // Where the connection really is: the system this one works through.
          <Stack gap={4}>
            <span className="text-13 font-medium text-ink">
              {t("via.title")}
            </span>
            <span className="flex flex-col gap-4 text-13 text-text">
              <PluginDependencyLines
                dependencies={dependencies}
                disabled={false}
                onConnect={show}
                calmLink={t("via.open")}
              />
            </span>
          </Stack>
        )}

        {plugin && stage === "install" && (
          <Stack gap={12}>
            <span className="text-14 text-text">
              {pickLocalized(plugin.description_localized, locale) ||
                plugin.description ||
                t("install.no_description")}
            </span>
            <Hint>{t("install.hint")}</Hint>
            {detail.data?.install_available === false ? (
              <InlineNotice tone="down" title={t("install.blocked")}>
                {detail.data.blocking_reasons?.join(" ")}
              </InlineNotice>
            ) : (
              <div>
                <Button variant="primary" onClick={() => setInstalling(true)}>
                  {t("install.button", { name: plugin.name })}
                </Button>
              </div>
            )}
          </Stack>
        )}

        {plugin && stage === "setup" && (
          <Stack gap={12}>
            <SetupNotice plugin={plugin} />
            {plugin.setup_fields.length > 0 && (
              <SetupFieldsPane
                pluginId={plugin.id}
                fields={plugin.setup_fields}
                onChanged={changed}
              />
            )}
            <Hint>{t("setup.secrets_note")}</Hint>
          </Stack>
        )}

        {plugin && stage === "connected" && (
          <Stack gap={12}>
            <span className="text-13 font-medium text-ink">
              {t("connected.title")}
            </span>
            <ConnectedWith plugin={plugin} parents={parents} />
            {plugin.setup_fields.length > 0 &&
              (editing ? (
                <>
                  <InlineNotice tone="warn" title={t("connected.edit_warning")}>
                    {t("connected.edit_warning_body", { name: plugin.name })}
                  </InlineNotice>
                  <SetupFieldsPane
                    pluginId={plugin.id}
                    fields={plugin.setup_fields}
                    onChanged={changed}
                  />
                </>
              ) : (
                <div>
                  <Button onClick={() => setEditing(true)}>
                    {t("connected.edit")}
                  </Button>
                </div>
              ))}
          </Stack>
        )}

        {plugin &&
          stage !== "install" &&
          plugin.readiness?.state !== "errored" && (
            <ConnectionCheck
              key={plugin.id}
              pluginId={plugin.id}
              onChecked={changed}
            />
          )}

        {plugin && (
          <AgentAccess
            plugin={plugin}
            agents={shown === pluginId ? agents : []}
            parents={parents}
          />
        )}
      </Stack>
    </Modal>
  );
}
