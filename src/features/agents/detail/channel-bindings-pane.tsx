"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ErrorBlock,
  Hint,
  Pane,
  Skeleton,
  Stack,
  Status,
  TextLink,
} from "@/components/ui";
import type { OperatorAgentDto } from "@/lib/core/agents";
import {
  clearChannelBinding,
  listOperatorChannels,
  type OperatorChannelDto,
} from "@/lib/core/channels";
import { useResource } from "@/lib/use-resource";

import { CanvasBindModal } from "../canvas/canvas-bind-modal";
import {
  isQuietConversation,
  isStaleBinding,
} from "../channels/conversation-state";
import { bindConversation } from "../shared/room-access";
import {
  type RoomAccessFeedback,
  roomAccessFeedback,
} from "../shared/room-access-lines";
import { RoomAccessFeedbackNotice } from "../shared/room-access-section";
import { useChannelNames } from "../shared/use-channel-names";
import { useErrorText } from "../shared/use-error-text";

const keyOf = (item: { channel_type: string; channel_key: string }) =>
  `${item.channel_type}\n${item.channel_key}`;

/** The conversations this agent answers in. Every change is written at once. */
export function ChannelBindingsPane({
  agent,
  onSaved,
}: {
  agent: OperatorAgentDto;
  onSaved: () => Promise<void>;
}) {
  const t = useTranslations("channels");
  const errorText = useErrorText("error", "channels");
  const { nameOf } = useChannelNames();
  const channels = useResource(() => listOperatorChannels(), []);
  const [assigning, setAssigning] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    feedback: RoomAccessFeedback;
    room: string;
  } | null>(null);

  const data = channels.data;
  if (!data) {
    return channels.error !== undefined ? (
      <ErrorBlock
        title={t("agent.load_error")}
        error={channels.error}
        onRetry={() => void channels.reload()}
      />
    ) : (
      <Skeleton height={150} />
    );
  }

  const reported = data.channels.filter(
    (channel) => channel.bound_agent_slug === agent.slug,
  );
  const reportedKeys = new Set(reported.map(keyOf));
  // Stored on the agent, but not in the list the channels report.
  const unreported = agent.bindings.filter(
    (binding) => !reportedKeys.has(keyOf(binding)),
  );
  const types = [
    ...new Set([
      ...data.directory_types,
      ...data.channels
        .filter((channel) => !isStaleBinding(channel, data))
        .map((channel) => channel.channel_type),
    ]),
  ].sort();
  const fallback = data.instance_default_slug;
  const fallbackName =
    data.agents.find((item) => item.slug === fallback)?.name ?? fallback;

  const reload = () => Promise.all([channels.reload(), onSaved()]);

  async function assign(channelType: string, channelKey: string) {
    setNotice(null);
    setError(null);
    const result = await bindConversation(channelType, channelKey, agent.slug);
    const feedback = roomAccessFeedback(result);
    if (feedback) {
      const label =
        data?.channels.find(
          (channel) =>
            channel.channel_type === channelType &&
            channel.channel_key === channelKey,
        )?.label ?? channelKey;
      setNotice({
        feedback,
        room: `${nameOf(channelType)} · ${label}`,
      });
    }
    setAssigning(false);
    await reload();
  }

  async function release(item: { channel_type: string; channel_key: string }) {
    setBusy(keyOf(item));
    setError(null);
    await clearChannelBinding(item.channel_type, item.channel_key)
      .then(() => reload())
      .catch((cause: unknown) => setError(errorText(cause)));
    setBusy(null);
  }

  const stateOf = (channel: OperatorChannelDto) =>
    isStaleBinding(channel, data) ? (
      <Status tone="warn" size={12}>
        {t("agent.stale")}
      </Status>
    ) : isQuietConversation(channel, data) ? (
      <Hint>{t("routing.quiet_note")}</Hint>
    ) : null;

  const rows = [
    ...reported.map((channel) => ({
      item: channel as { channel_type: string; channel_key: string },
      label: channel.label || channel.channel_key,
      state: stateOf(channel),
    })),
    ...unreported.map((binding) => ({
      item: binding as { channel_type: string; channel_key: string },
      label: binding.channel_key,
      state: <Hint>{t("agent.unreported")}</Hint>,
    })),
  ];

  return (
    <Stack gap={12}>
      {notice && (
        <RoomAccessFeedbackNotice
          {...notice}
          agentName={agent.name}
          context="line"
          onDismiss={() => setNotice(null)}
        />
      )}
      {error && <ErrorBlock what={error} />}
      <Pane
        flush
        title={t("agent.title")}
        description={
          fallbackName && fallback !== agent.slug
            ? t("agent.fallback", { fallback: fallbackName })
            : undefined
        }
        actions={
          types.length > 0 ? (
            <Button size={32} icon="plus" onClick={() => setAssigning(true)}>
              {t("agent.assign")}
            </Button>
          ) : undefined
        }
      >
        {types.length === 0 && rows.length === 0 ? (
          <div className="flex flex-wrap items-center gap-12 p-18">
            <Hint>{t("agent.no_channels")}</Hint>
            <TextLink href="/system/channels" icon="arrow-right">
              {t("agent.to_setup")}
            </TextLink>
          </div>
        ) : rows.length === 0 ? (
          <div className="p-18">
            <Hint>{t("agent.empty", { name: agent.name })}</Hint>
          </div>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {rows.map(({ item, label, state }) => (
              <li
                key={keyOf(item)}
                className="flex items-center justify-between gap-16 border-b border-b-line px-18 py-12 last:border-b-0"
              >
                <div
                  className="flex min-w-0 flex-col gap-2"
                  title={item.channel_key}
                >
                  <span className="truncate text-14 font-medium text-ink">
                    {label}
                  </span>
                  <span className="text-13 text-text">
                    {nameOf(item.channel_type)}
                  </span>
                  {state}
                </div>
                <Button
                  size={32}
                  variant="ghost"
                  aria-label={t("agent.release_aria", { channel: label })}
                  loading={busy === keyOf(item)}
                  disabled={busy !== null}
                  onClick={() => void release(item)}
                >
                  {t("agent.release")}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Pane>
      {assigning && (
        <CanvasBindModal
          channels={data}
          channelTypes={types}
          agents={[agent]}
          prefill={{ agentSlug: agent.slug }}
          fixedAgent
          typeLabel={nameOf}
          errorText={errorText}
          onSubmit={assign}
          onClose={() => setAssigning(false)}
        />
      )}
    </Stack>
  );
}
