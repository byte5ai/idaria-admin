"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ErrorBlock,
  Hint,
  InlineNotice,
  Mono,
  Pane,
  Skeleton,
  Stack,
  Status,
  Switch,
  Table,
  TableScroll,
  Td,
  Th,
} from "@/components/ui";
import {
  getAgentPlugins,
  listAgentPluginCatalog,
  listDefaultAgentEntries,
  toggleAgentPlugin,
} from "@/lib/core/agents";
import { useResource } from "@/lib/use-resource";

import { isInstanceEntry } from "../list/default-agents";
import { useErrorText } from "../shared/use-error-text";
import { PluginAssignment } from "./plugin-assignment";

export function PluginsTab({ slug }: { slug: string }) {
  const t = useTranslations("agents");
  const errorText = useErrorText();
  const plugins = useResource(() => getAgentPlugins(slug), [slug]);
  const catalog = useResource(() => listAgentPluginCatalog(), []);
  // ADR-0366 — the instance default holds the base modules only. A failed
  // read shows no notice: the table below stays the source of truth.
  const defaults = useResource(() => listDefaultAgentEntries(), []);
  const isInstanceDefault = (defaults.data ?? []).some(
    (entry) => isInstanceEntry(entry) && entry.agent_slug === slug,
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function toggle(id: string, enabled: boolean) {
    setBusy(id);
    setError(null);
    await toggleAgentPlugin(slug, id, enabled)
      .then(() => plugins.reload())
      .catch((cause: unknown) => setError(errorText(cause)));
    setBusy(null);
  }

  if (plugins.error !== undefined && !plugins.data) {
    return (
      <ErrorBlock
        title={t("plugin.assigned_title")}
        what={errorText(plugins.error)}
        error={plugins.error}
        onRetry={() => void plugins.reload()}
      />
    );
  }
  if (!plugins.data) return <Skeleton height={260} />;

  const names = new Map(
    (catalog.data?.items ?? []).map((entry) => [entry.id, entry.name]),
  );
  const rows = [...plugins.data.plugins].sort((a, b) =>
    a.id.localeCompare(b.id),
  );

  return (
    <Stack gap={16}>
      {isInstanceDefault && (
        <InlineNotice tone="info" title={t("plugin.instance_default_title")}>
          {t("plugin.instance_default_hint")}
        </InlineNotice>
      )}
      {error && <ErrorBlock what={error} />}
      <Pane
        flush
        title={t("plugin.assigned_title")}
        description={t("plugin.assigned_hint")}
      >
        {rows.length === 0 ? (
          <div className="p-18">
            <Hint>{t("plugin.none_assigned")}</Hint>
          </div>
        ) : (
          <TableScroll>
            <Table rowHeight={52}>
              <thead>
                <tr>
                  <Th>{t("plugin.plugin")}</Th>
                  <Th className="w-96">{t("plugin.active")}</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((plugin) => (
                  <tr key={plugin.id}>
                    <Td strong>
                      <div className="flex flex-col gap-2">
                        <span className="text-14 font-medium text-ink">
                          {names.get(plugin.id) ?? plugin.id}
                        </span>
                        <Mono size={12} color="meta">
                          {plugin.id}
                        </Mono>
                        {isInstanceDefault && plugin.enabled && (
                          // #2423, ADR-0366 — stored, not in effect here.
                          <Status tone="warn" size={12}>
                            {t("plugin.inactive_on_default")}
                          </Status>
                        )}
                      </div>
                    </Td>
                    <Td>
                      <Switch
                        checked={plugin.enabled}
                        disabled={busy !== null}
                        aria-label={t("overview.detail_toggle_aria", {
                          plugin: names.get(plugin.id) ?? plugin.id,
                        })}
                        onChange={(next) => void toggle(plugin.id, next)}
                      />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </TableScroll>
        )}
      </Pane>
      {catalog.error !== undefined && !catalog.data ? (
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
      ) : catalog.data ? (
        <PluginAssignment
          key={JSON.stringify(plugins.data.plugins)}
          slug={slug}
          plugins={plugins.data.plugins}
          catalog={catalog.data.items}
          locked={busy !== null}
          onSaved={plugins.reload}
        />
      ) : (
        <Skeleton height={260} />
      )}
    </Stack>
  );
}
