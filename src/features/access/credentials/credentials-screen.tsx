"use client";

import { useTranslations } from "next-intl";

import { Page, PageHeader, Tabs } from "@/components/ui";
import { listPendingAsks } from "@/lib/core/admin-credentials";
import { useResource } from "@/lib/use-resource";

import { CREDENTIAL_ASKS_PATH, CREDENTIALS_PATH } from "../paths";
import { AsksPane } from "./asks-pane";
import { KeychainPane } from "./keychain-pane";

export type CredentialsTab = "keychain" | "asks";

/** Keychain and ask inbox share one header; each tab is a route of its own. */
export function CredentialsScreen({ tab }: { tab: CredentialsTab }) {
  const t = useTranslations("credentials");
  const pending = useResource(() => listPendingAsks());
  const waiting = pending.data?.length ?? 0;

  return (
    <Page>
      <PageHeader
        title={t("page.title")}
        breadcrumbs={[
          { label: t("page.section") },
          { label: t("page.title"), href: CREDENTIALS_PATH },
        ]}
        description={t("page.description")}
        {...(pending.data
          ? {
              situation: {
                context: t("situation.count", { count: waiting }),
                ...(waiting > 0
                  ? { attention: t("situation.waiting", { count: waiting }) }
                  : {}),
              },
            }
          : {})}
      />
      <Tabs
        aria-label={t("tab.label")}
        value={tab}
        items={[
          {
            value: "keychain",
            label: t("tab.keychain"),
            href: CREDENTIALS_PATH,
          },
          {
            value: "asks",
            label: t("tab.asks"),
            href: CREDENTIAL_ASKS_PATH,
            ...(waiting > 0 ? { count: waiting } : {}),
          },
        ]}
      />
      {tab === "keychain" ? <KeychainPane /> : <AsksPane pending={pending} />}
    </Page>
  );
}
