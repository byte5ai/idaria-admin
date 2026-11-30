"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

import {
  Code,
  Hint,
  Select,
  Skeleton,
  Status,
  TextLink,
} from "@/components/ui";
import type { EnabledAgentDto, EnabledAgentsListDto } from "@/lib/core/agents";
import type { Resource } from "@/lib/use-resource";

function agentDescription(
  agent: EnabledAgentDto,
  isDefault: boolean,
  t: ReturnType<typeof useTranslations>,
): string {
  return [
    agent.name,
    agent.description,
    t("orchestrator.privacy", { profile: agent.privacy_profile }),
    isDefault ? t("orchestrator.default") : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function Picker({
  agents,
  selected,
  onSelect,
}: {
  agents: Resource<EnabledAgentsListDto>;
  selected: string | undefined;
  onSelect: (slug: string) => void;
}) {
  const t = useTranslations("workbench");
  if (agents.error) {
    return (
      <span className="inline-flex items-center gap-8">
        <Hint>{t("orchestrator.unavailable")}</Hint>
        <TextLink onClick={() => void agents.reload()}>
          {t("button.reload")}
        </TextLink>
      </span>
    );
  }
  if (!agents.data) return <Skeleton height={12} width={160} />;
  if (agents.data.agents.length <= 1) return null;
  return (
    <Select
      aria-label={t("orchestrator.label")}
      className="w-240"
      value={selected ?? agents.data.default_slug ?? undefined}
      onChange={onSelect}
      options={agents.data.agents.map((agent) => ({
        value: agent.slug,
        label: agent.slug,
        mono: true,
        description: agentDescription(
          agent,
          agent.slug === agents.data?.default_slug,
          t,
        ),
      }))}
    />
  );
}

export function ChatHeader({
  compact = false,
  title,
  pinned,
  agents,
  selected,
  onSelect,
}: {
  /** Popover: the frame already says what this is. */
  compact?: boolean;
  title: string;
  /** Set after the first turn: the session stays bound to this orchestrator. */
  pinned: string | undefined;
  agents: Resource<EnabledAgentsListDto>;
  selected: string | undefined;
  onSelect: (slug: string) => void;
}) {
  const t = useTranslations("workbench");
  return (
    <div className="flex flex-wrap items-center gap-12">
      <span className="min-w-0 overflow-hidden text-18 font-medium text-ellipsis whitespace-nowrap text-ink">
        {title}
      </span>
      {pinned ? (
        <span
          className="text-13 leading-[1.45] text-meta"
          title={t("orchestrator.pinned_hint")}
        >
          {t("orchestrator.pinned")}{" "}
          <Link href={`/agents/orchestrators/${encodeURIComponent(pinned)}`}>
            <Code size={12} color="text">
              {pinned}
            </Code>
          </Link>
          <span className="sr-only">{t("orchestrator.pinned_hint")}</span>
        </span>
      ) : (
        <Picker agents={agents} selected={selected} onSelect={onSelect} />
      )}
      {!compact && (
        <>
          <span className="flex-1" />
          <Status tone="warn">{t("title.debug_tool")}</Status>
        </>
      )}
    </div>
  );
}
