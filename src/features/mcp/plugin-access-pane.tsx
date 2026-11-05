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

import { McpError } from "./mcp-error";

export function PluginAccessPane() {
  const t = useTranslations("mcp");
  const data = useResource(() => listMcpPluginCandidates(), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>();

  const toggle = async (pluginId: string, serverId: string, on: boolean) => {
    setBusy(`${pluginId} ${serverId}`);
    setError(undefined);
    await (
      on
        ? grantPluginMcpServer(pluginId, serverId)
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
