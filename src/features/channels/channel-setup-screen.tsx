"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ErrorBlock,
  Hint,
  InlineNotice,
  Page,
  PageHeader,
  Pane,
  SkeletonLines,
  Status,
  TextLink,
} from "@/components/ui";
import { ConnectSystemModal } from "@/features/agents/connect-system/connect-system-modal";
import { usePluginStatus } from "@/features/plugins/plugin-text";
import { listStorePlugins } from "@/lib/core/api";
import {
  type DisclosureHealthDto,
  shouldShowDisclosureNotice,
} from "@/lib/core/disclosure";
import { pickLocalized } from "@/lib/core/localized";
import type { Plugin } from "@/lib/core/store-types";
import { useResource } from "@/lib/use-resource";

import { splitChannelPlugins } from "./channel-plugins";
import { DisclosureNotice } from "./disclosure-notice";
import { LeftoverBindingsPane } from "./leftover-bindings-pane";

function ChannelRow({
  plugin,
  action,
  onOpen,
}: {
  plugin: Plugin;
  action: string;
  onOpen: () => void;
}) {
  const t = useTranslations("channel_setup");
  const locale = useLocale();
  const status = usePluginStatus()(plugin);
  const needsAction = status.tone === "warn" || status.tone === "down";
  const description =
    pickLocalized(plugin.description_localized, locale) ?? plugin.description;
  return (
    <li className="flex flex-wrap items-center justify-between gap-16 border-b border-b-line px-14 py-12">
      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-4">
        <span className="text-14 font-medium text-ink">{plugin.name}</span>
        {description && (
          <span className="line-clamp-2 max-w-[72ch] text-13 leading-[1.5] text-text">
            {description}
          </span>
        )}
        {needsAction && (
          <span className="flex flex-wrap items-center gap-8">
            <Status tone={status.tone}>{status.label}</Status>
            {status.detail && <Hint>{status.detail}</Hint>}
          </span>
        )}
      </div>
      <Button
        size={32}
        aria-label={t("row.action_for", { action, name: plugin.name })}
        onClick={onOpen}
      >
        {action}
      </Button>
    </li>
  );
}

/** Connecting channels to the instance. Who answers is set on the agent. */
export function ChannelSetupScreen({
  posture,
}: {
  posture: DisclosureHealthDto | null;
}) {
  const t = useTranslations("channel_setup");
  const store = useResource(() => listStorePlugins(), []);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const { installed, available } = splitChannelPlugins(store.data?.items ?? []);
  const loaded = store.data !== undefined;
  const none = loaded && installed.length === 0;
  const registryDown = (store.data?.registries ?? []).some(
    (registry) => !registry.ok,
  );

  const rows = (plugins: readonly Plugin[], action: string) => (
    <ul className="m-0 flex list-none flex-col p-0">
      {plugins.map((plugin) => (
        <ChannelRow
          key={plugin.id}
          plugin={plugin}
          action={action}
          onOpen={() => setOpen(plugin.id)}
        />
      ))}
    </ul>
  );

  return (
    <Page>
      <PageHeader
        title={t("page.title")}
        breadcrumbs={[
          { label: t("page.group") },
          { label: t("page.title"), href: "/system/channels" },
        ]}
        description={t("page.description")}
        actions={
          <>
            <TextLink href="/agents/all" icon="arrow-right">
              {t("page.to_agents")}
            </TextLink>
            {installed.length > 0 && (
              <Button
                icon="plus"
                aria-expanded={adding}
                onClick={() => setAdding(!adding)}
              >
                {t("button.add_channel")}
              </Button>
            )}
          </>
        }
      />
      {posture && shouldShowDisclosureNotice(posture) && (
        <DisclosureNotice posture={posture} />
      )}
      {open && (
        <ConnectSystemModal
          pluginId={open}
          onChanged={() => void store.reload()}
          onClose={() => setOpen(null)}
        />
      )}
      {!loaded &&
        (store.error !== undefined ? (
          <ErrorBlock
            title={t("load_failed")}
            error={store.error}
            onRetry={() => void store.reload()}
          />
        ) : (
          <Pane>
            <SkeletonLines />
          </Pane>
        ))}
      {loaded && (adding || none) && (
        <Pane
          flush
          title={t("available.title")}
          description={none ? t("available.none_installed") : undefined}
        >
          {registryDown && (
            <div className="p-14">
              <InlineNotice tone="warn" title={t("available.registry_down")} />
            </div>
          )}
          {available.length > 0 ? (
            rows(available, t("button.add"))
          ) : (
            <div className="flex flex-wrap items-center gap-12 p-14">
              <Hint>{t("available.empty")}</Hint>
              <TextLink href="/capabilities/plugins" icon="arrow-right">
                {t("available.to_plugins")}
              </TextLink>
            </div>
          )}
        </Pane>
      )}
      {installed.length > 0 && (
        <Pane flush title={t("installed.title")}>
          {rows(installed, t("button.setup"))}
        </Pane>
      )}
      <LeftoverBindingsPane />
    </Page>
  );
}
