"use client";

import { useTranslations } from "next-intl";

import {
  Hint,
  Mono,
  Page,
  PageHeader,
  Pane,
  Prose,
  Stack,
  TextLink,
} from "@/components/ui";

const REPOSITORY = "https://github.com/byte5ai/idaria";

const FAQ = [
  { key: "invalid_key", href: "/system/llm" },
  { key: "plugin_needs_config", href: "/capabilities/plugins" },
  { key: "cli_not_installed", href: "/system/llm?tab=subscriptions" },
  { key: "no_models", href: "/system/llm" },
] as const;

const LINKS = [
  { key: "documentation", href: `${REPOSITORY}/tree/main/docs` },
  { key: "repository", href: REPOSITORY },
  { key: "discussions", href: `${REPOSITORY}/discussions` },
  { key: "open_issue", href: `${REPOSITORY}/issues` },
] as const;

export function HelpScreen({ version }: { version: string }) {
  const t = useTranslations("help");
  return (
    <Page>
      <PageHeader title={t("title")} description={t("intro")} />
      <Pane title={t("section.faq")}>
        <Stack gap={18}>
          {FAQ.map(({ key, href }) => (
            <Stack key={key} gap={6}>
              <span className="text-14 font-medium text-ink">
                {t(`faq.${key}.question`)}
              </span>
              <Prose>{t(`faq.${key}.answer`)}</Prose>
              <TextLink href={href} icon="arrow-right">
                {t(`faq.${key}.action`)}
              </TextLink>
            </Stack>
          ))}
        </Stack>
      </Pane>
      <Pane title={t("section.links")} description={t("links_hint")}>
        <Stack gap={8}>
          {LINKS.map(({ key, href }) => (
            <TextLink key={key} href={href} external icon="external">
              {t(`link.${key}`)}
            </TextLink>
          ))}
        </Stack>
      </Pane>
      <Hint>
        {t("build")} <Mono>{version}</Mono>
      </Hint>
    </Page>
  );
}
