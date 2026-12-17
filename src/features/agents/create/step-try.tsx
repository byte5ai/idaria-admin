"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo } from "react";

import {
  Callout,
  ErrorBlock,
  Radio,
  RadioGroup,
  Skeleton,
  Stack,
} from "@/components/ui";
import { ChatConversation } from "@/features/workbench/chat-conversation";
import {
  RequireChatSessions,
  useChatActivation,
} from "@/features/workbench/chat-runtime";
import { fetchAvailableAgents } from "@/lib/core/available-agents";
import { useResource } from "@/lib/use-resource";

import { useDockSessions } from "../canvas/use-chat-dock";
import { OTHER_AREA } from "./create-logic";

export type Audience = "me" | "everyone";

const ATTEMPTS = 10;
const WAIT_MS = 1000;
const noop = () => undefined;

/** The runtime picks a new agent up a moment after it was enabled. */
async function waitUntilReachable(slug: string): Promise<true> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const { agents } = await fetchAvailableAgents({ channel: "web" });
    if (agents.some((agent) => agent.slug === slug)) return true;
    await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
  }
  throw new Error(`agent "${slug}" is not reachable in the web chat yet`);
}

function TestChat({ slug }: { slug: string }) {
  const slugs = useMemo(() => [slug], [slug]);
  const { chats } = useDockSessions(slugs, noop, noop);
  const sessionId = chats[0]?.sessionId ?? null;
  if (sessionId === null) return <Skeleton height={120} />;
  return (
    <ChatConversation
      key={sessionId}
      compact
      sessionId={sessionId}
      agentSlug={slug}
    />
  );
}

export function StepTry({
  slug,
  name,
  area,
  audience,
  disabled,
  onAudience,
}: {
  slug: string;
  name: string;
  area: string | null;
  audience: Audience;
  disabled: boolean;
  onAudience: (value: Audience) => void;
}) {
  const t = useTranslations("agent_create");
  const { activate } = useChatActivation();
  useEffect(() => activate(), [activate]);
  const reachable = useResource(() => waitUntilReachable(slug), [slug]);
  return (
    <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] items-start gap-24 max-[1099px]:grid-cols-1">
      {reachable.error !== undefined && !reachable.data ? (
        <ErrorBlock
          title={t("try.not_ready", { name })}
          error={reachable.error}
          onRetry={() => void reachable.reload()}
        />
      ) : (
        <section
          aria-label={t("try.chat", { name })}
          className="glass flex h-480 min-w-0 flex-col gap-12 overflow-hidden rounded-panel border border-line px-16 pt-12 pb-14"
        >
          {reachable.data ? (
            <RequireChatSessions fallback={<Skeleton height={120} />}>
              <TestChat slug={slug} />
            </RequireChatSessions>
          ) : (
            <Skeleton height={120} />
          )}
        </section>
      )}
      <Stack gap={20}>
        {area !== null && area !== OTHER_AREA && (
          <Callout title={t("try.example")}>
            {t(`area.${area}_question`)}
          </Callout>
        )}
        <Callout title={t("try.real_title")}>{t("try.real", { name })}</Callout>
        <RadioGroup
          label={t("try.audience", { name })}
          value={audience}
          disabled={disabled}
          onChange={(value) => onAudience(value as Audience)}
        >
          <Radio
            value="me"
            label={t("try.me")}
            description={t("try.me_hint")}
          />
          <Radio
            value="everyone"
            label={t("try.everyone")}
            description={t("try.everyone_hint")}
          />
        </RadioGroup>
      </Stack>
    </div>
  );
}
