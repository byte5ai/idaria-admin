"use client";

import { useTranslations } from "next-intl";

import { EmptyState, TextLink } from "@/components/ui";

const PLUGIN_CATALOGUE_PATH = "/capabilities/plugins";

/**
 * ADR 0398 — what a direct link to a hidden feature shows: one statement and
 * the way to the plugin catalogue, not a warning or an empty table.
 */
export function NotSetUp({ title }: { title?: string }) {
  const t = useTranslations("global");
  return (
    <EmptyState
      {...(title ? { title } : {})}
      message={t("not_set_up.message")}
      hint={t("not_set_up.hint")}
      action={
        <TextLink href={PLUGIN_CATALOGUE_PATH} icon="arrow-right">
          {t("not_set_up.link")}
        </TextLink>
      }
    />
  );
}
