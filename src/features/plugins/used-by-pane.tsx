"use client";

import { useTranslations } from "next-intl";

import {
  ErrorBlock,
  Hint,
  Pane,
  SkeletonLines,
  TextLink,
} from "@/components/ui";
import type { OperatorAgentDto } from "@/lib/core/agents";

/** Read only: a plugin is added and removed at the agent. */
export function UsedByPane({
  agents,
  error,
  onRetry,
}: {
  /** `undefined`: not read yet, or not readable. */
  agents: readonly OperatorAgentDto[] | undefined;
  error: unknown;
  onRetry: () => void;
}) {
  const t = useTranslations("plugins");
  if (!agents && error !== undefined) {
    return (
      <ErrorBlock
        title={t("used_by.title")}
        what={t("used_by.load_failed")}
        error={error}
        onRetry={onRetry}
      />
    );
  }
  return (
    <Pane title={t("used_by.title")} gap={10}>
      {!agents ? (
        <SkeletonLines />
      ) : agents.length > 0 ? (
        <ul className="m-0 flex list-none flex-wrap gap-x-18 gap-y-8 p-0">
          {agents.map((agent) => (
            <li key={agent.id}>
              <TextLink
                href={`/agents/all/${encodeURIComponent(agent.slug)}?tab=plugins`}
              >
                {agent.name}
              </TextLink>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-wrap items-center gap-12">
          <Hint>{t("used_by.empty")}</Hint>
          <TextLink href="/agents/all" icon="arrow-right">
            {t("used_by.to_agents")}
          </TextLink>
        </div>
      )}
    </Pane>
  );
}
