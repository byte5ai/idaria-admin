"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Code,
  DegradedSection,
  EmptyState,
  Hint,
  Pane,
  Skeleton,
  Stack,
  Switch,
} from "@/components/ui";
import {
  grantPluginMcpServer,
  listMcpPluginCandidates,
  revokePluginMcpServer,
} from "@/lib/core/agent-builder";
import { useResource } from "@/lib/use-resource";

import { useBroadReachConfirm } from "../agents/shared/broad-reach";
import { McpError } from "./mcp-error";

export function PluginAccessPane() {
  const t = useTranslations("mcp");
  const data = useResource(() => listMcpPluginCandidates(), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>();
  // #2054: a server granted to a plugin reaches every agent holding it; the
  // refusal names the agent that would get every connected system.
  const broadReach = useBroadReachConfirm();

  const toggle = async (pluginId: string, serverId: string, on: boolean) => {
    setBusy(`${pluginId} ${serverId}`);
    setError(undefined);
    await (
      on
        ? broadReach.guard("", (confirm) =>
            grantPluginMcpServer(pluginId, serverId, confirm),
          )
        : revokePluginMcpServer(pluginId, serverId)
    )
      .then(data.reload)
      .catch((cause: unknown) => setError(cause));
    setBusy(null);
  };

  if (data.error && !data.data) {
    return (
      <DegradedSection
        title={t("tab.plugins")}
        reason={t("error.plugins_failed")}
        onRetry={() => void data.reload()}
      />
    );
  }
  if (!data.data) return <Skeleton height={120} />;

  const { plugins, servers } = data.data;
  if (plugins.length === 0) {
    return (
      <EmptyState
        message={t("empty.no_plugins")}
        hint={t("plugin.description")}
      />
    );
  }

  return (
    <Stack gap={16}>
      {broadReach.dialog}
      <Hint>{t("plugin.description")}</Hint>
      {Boolean(error) && <McpError error={error} />}
      {plugins.map((plugin) => (
        <Pane
          key={plugin.pluginId}
          pad={16}
          title={plugin.name}
          description={
            <Code size={12} color="meta">
              {plugin.pluginId}
            </Code>
          }
        >
          <Stack>
            {plugin.serversHint.length > 0 && (
              <Hint>
                {t("plugin.suggested", { hint: plugin.serversHint.join(", ") })}
              </Hint>
            )}
            {servers.length === 0 && <Hint>{t("empty.no_servers")}</Hint>}
            {servers.map((server) => (
              <Switch
                key={server.id}
                label={server.name}
                description={
                  server.status === "disabled"
                    ? t("status.disabled")
                    : undefined
                }
                checked={plugin.grantedServerIds.includes(server.id)}
                disabled={busy === `${plugin.pluginId} ${server.id}`}
                onChange={(on) => void toggle(plugin.pluginId, server.id, on)}
              />
            ))}
          </Stack>
        </Pane>
      ))}
    </Stack>
  );
}
