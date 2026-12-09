"use client";

import { useTranslations } from "next-intl";

import { Code, Icon, Stack } from "@/components/ui";

/**
 * ADR-0423 — the plugin's capabilities that run only as a workflow step: no
 * agent that holds the plugin gets them as a tool. Nothing when there are
 * none.
 */
export function ConductorOnlyTools({
  tools,
}: {
  tools: readonly string[] | undefined;
}) {
  const t = useTranslations("plugins");
  if (!tools || tools.length === 0) return null;
  return (
    <div className="flex min-w-0 items-start justify-start gap-10">
      <span className="mt-1 flex">
        <Icon name="route" size={14} className="text-meta" />
      </span>
      <Stack gap={4} className="min-w-0 text-14 text-text">
        <span>{t("conductor_only.line", { count: tools.length })}</span>
        <span className="flex flex-wrap gap-6">
          {tools.map((id) => (
            <Code key={id} size={12}>
              {id}
            </Code>
          ))}
        </span>
      </Stack>
    </div>
  );
}
