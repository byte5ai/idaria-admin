"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import { Page, PageHeader, Tabs } from "@/components/ui";
import {
  type AdminProvider,
  getProviders,
  type ProvidersResponse,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { LlmProviders } from "./llm-providers";
import { LlmSubscriptions } from "./llm-subscriptions";

type LlmTab = "providers" | "subscriptions";

/** Up to two providers are named, more would break the line. */
const NAMED_PROVIDERS = 2;

/** Same reading as the provider row: only proof counts, a cooldown is down. */
function isRunning(provider: AdminProvider): boolean {
  if (provider.cooldown) return false;
  if (provider.toolLess)
    return provider.installed !== false && provider.connected;
  if (provider.oauthConnect) return provider.connected;
  return provider.status === "verified";
}

function usesKey(provider: AdminProvider): boolean {
  return !provider.toolLess && !provider.oauthConnect;
}

/** A keyless provider without a key has nothing to check. */
function isUnchecked(provider: AdminProvider): boolean {
  const stored = provider.hasKey ?? provider.connected;
  return (
    usesKey(provider) &&
    provider.status === "unverified" &&
    (provider.requiresApiKey !== false || stored)
  );
}

function useSituation(data: ProvidersResponse | undefined) {
  const t = useTranslations("system_llm");
  const format = useFormatter();
  // Without the vault the verdicts say nothing about the keys.
  if (!data?.vault_available) return undefined;

  const { providers } = data;
  const running = providers
    .filter(isRunning)
    .map((provider) => provider.label)
    .sort();
  const context =
    running.length === 0
      ? t("situation.none")
      : running.length > NAMED_PROVIDERS
        ? t("situation.running_count", { count: running.length })
        : t("situation.running", {
            count: running.length,
            names: format.list(running),
          });

  const flagged = (
    key: "rejected" | "cooldown" | "unverified",
    list: readonly AdminProvider[],
  ) =>
    list.length > 0
      ? t(`situation.${key}`, {
          count: list.length,
          provider: list[0]?.label ?? "",
        })
      : undefined;
  const attention =
    flagged(
      "rejected",
      providers.filter((p) => usesKey(p) && p.status === "invalid"),
    ) ??
    flagged(
      "cooldown",
      providers.filter((p) => p.cooldown !== undefined),
    ) ??
    flagged("unverified", providers.filter(isUnchecked));

  return { context, attention };
}

/** The entry tab comes from the URL, switching does not change it. */
export function LlmScreen({ initialTab }: { initialTab: LlmTab }) {
  const t = useTranslations("system_llm");
  const tSystem = useTranslations("system");
  const [tab, setTab] = useState<LlmTab>(initialTab);
  // Lives here for the header; a tab switch still reads the verdicts fresh.
  const providers = useResource(() => getProviders(), [tab]);
  const situation = useSituation(
    providers.error == null ? providers.data : undefined,
  );

  return (
    <Page>
      <PageHeader
        title={t("page.title")}
        situation={situation}
        description={t("page.description")}
        breadcrumbs={[
          { label: tSystem("crumb.system"), href: "/system/platform" },
          { label: tSystem("crumb.llm"), href: "/system/llm" },
        ]}
      />
      <Tabs
        aria-label={t("page.title")}
        value={tab}
        onChange={setTab}
        items={[
          { value: "providers", label: t("page.tab_keys") },
          { value: "subscriptions", label: t("page.tab_subscriptions") },
        ]}
      />
      {tab === "providers" ? (
        <LlmProviders
          resource={providers}
          onShowSubscriptions={() => setTab("subscriptions")}
        />
      ) : (
        <LlmSubscriptions
          onShowProviders={() => setTab("providers")}
          onRefreshed={() => void providers.reload()}
        />
      )}
    </Page>
  );
}
