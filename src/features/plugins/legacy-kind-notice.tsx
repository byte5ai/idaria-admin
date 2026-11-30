"use client";

import { useTranslations } from "next-intl";

import { InlineNotice, Stack } from "@/components/ui";
import { isLegacyKind, type PluginKind } from "@/lib/core/store-types";

/**
 * Spec 2042 §5.10: the kernel accepts no new version of a plugin of a retired
 * kind. Says so on the plugin's page, with what to do. Nothing for any other
 * kind.
 */
export function LegacyKindNotice({ kind }: { kind: PluginKind }) {
  const t = useTranslations("plugins");
  if (!isLegacyKind(kind)) return null;
  const which = kind === "agent" ? "agent" : "extension";
  return (
    <InlineNotice tone="warn" title={t("legacy_kind.title")}>
      <Stack gap={4}>
        <span>{t(`legacy_kind.${which}_what`)}</span>
        <span>{t(`legacy_kind.${which}_next`)}</span>
      </Stack>
    </InlineNotice>
  );
}
