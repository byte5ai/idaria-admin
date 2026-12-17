"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button, ErrorBlock, Pane } from "@/components/ui";
import { isStaleBinding } from "@/features/agents/channels/conversation-state";
import { channelTypeLabel } from "@/features/agents/shared/agent-format";
import { useErrorText } from "@/features/agents/shared/use-error-text";
import {
  clearChannelBinding,
  listOperatorChannels,
  type OperatorChannelDto,
} from "@/lib/core/channels";
import { runtimeUnavailableCause } from "@/lib/core/runtime-readiness";
import { useResource } from "@/lib/use-resource";

/**
 * Assignments no agent's page can take back: the agent is deleted, or nothing
 * serves the channel any more. Nothing to show is the normal case.
 */
export function LeftoverBindingsPane() {
  const t = useTranslations("channels");
  const errorText = useErrorText("error", "channels");
  const channels = useResource(() => listOperatorChannels(), []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const data = channels.data;

  if (!data) {
    return channels.error === undefined ||
      runtimeUnavailableCause(channels.error) !== null ? null : (
      <ErrorBlock
        title={t("agent.load_error")}
        error={channels.error}
        onRetry={() => void channels.reload()}
      />
    );
  }
  const leftovers = data.channels.filter(
    (channel) =>
      channel.bound_agent_status === "deleted" || isStaleBinding(channel, data),
  );
  if (leftovers.length === 0) return null;

  async function release(channel: OperatorChannelDto) {
    setBusy(true);
    setError(null);
    await clearChannelBinding(channel.channel_type, channel.channel_key)
      .then(() => channels.reload())
      .catch((cause: unknown) => setError(errorText(cause)));
    setBusy(false);
  }

  return (
    <Pane
      flush
      title={t("leftover.title")}
      description={t("leftover.description")}
    >
      {error && (
        <div className="p-14">
          <ErrorBlock what={error} />
        </div>
      )}
      <ul className="m-0 flex list-none flex-col p-0">
        {leftovers.map((channel) => {
          const label = channel.label || channel.channel_key;
          return (
            <li
              key={`${channel.channel_type}:${channel.channel_key}`}
              className="flex items-center justify-between gap-16 border-b border-b-line px-14 py-12 last:border-b-0"
            >
              <div
                className="flex min-w-0 flex-col gap-2"
                title={channel.channel_key}
              >
                <span className="truncate text-14 font-medium text-ink">
                  {label}
                </span>
                <span className="text-13 text-text">
                  {channelTypeLabel(channel.channel_type)} ·{" "}
                  {t(
                    channel.bound_agent_status === "deleted"
                      ? "leftover.agent_deleted"
                      : "leftover.channel_gone",
                    {
                      name:
                        channel.bound_agent_name ??
                        channel.bound_agent_slug ??
                        "–",
                    },
                  )}
                </span>
              </div>
              <Button
                size={32}
                variant="ghost"
                aria-label={t("agent.release_aria", { channel: label })}
                disabled={busy}
                onClick={() => void release(channel)}
              >
                {t("agent.release")}
              </Button>
            </li>
          );
        })}
      </ul>
    </Pane>
  );
}
