"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { InlineNotice } from "@/components/ui";

import { OkNotice } from "./plugin-text";

/** How a connection attempt ended, as the core's OAuth broker put it in the URL. */
export type OAuthResult = { connected?: string; reason?: string };

/**
 * `expired` also stands for a link that was opened before, so it says nothing
 * about the connection itself (AUT-42 in the core).
 */
export function OAuthResultNotice({
  connected,
  reason,
  toSettings,
}: OAuthResult & {
  /** The jump to the plugin's setup fields, where the page has them. */
  toSettings?: ReactNode;
}) {
  const t = useTranslations("plugins");
  if (connected === "ok") return <OkNotice title={t("oauth.connected")} />;
  if (connected !== "error") return null;
  if (reason === "expired") {
    return (
      <InlineNotice
        tone="info"
        title={t("oauth.link_spent")}
        actions={toSettings}
      >
        {t("oauth.link_spent_hint")}
      </InlineNotice>
    );
  }
  return (
    <InlineNotice tone="down" title={t("oauth.failed")}>
      {reason ? t("oauth.failed_reason", { reason }) : undefined}
    </InlineNotice>
  );
}
