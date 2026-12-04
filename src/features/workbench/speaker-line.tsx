"use client";

import { useTranslations } from "next-intl";

import { Icon } from "@/components/ui";
import type { MessageSpeaker } from "@/lib/core/chat-sessions";

import { AgentAvatar } from "./agent-avatar";
import { speakerAvatarUrl } from "./chat-send";

/**
 * #2045 — who a message is from, stamped by the harness, never by the model:
 * the agent's avatar and name, or the management layer's system notice.
 */
export function SpeakerLine({ speaker }: { speaker: MessageSpeaker }) {
  const t = useTranslations("workbench");
  if (speaker.kind === "system") {
    return (
      <span className="inline-flex items-center gap-8 text-13 font-medium text-meta">
        <Icon name="help" size={14} />
        {t("speaker.system")}
      </span>
    );
  }
  return (
    <span className="inline-flex min-w-0 items-center gap-8 text-13 font-medium text-text">
      <AgentAvatar
        name={speaker.displayName}
        url={speakerAvatarUrl(speaker.avatarUrl)}
        alt={t("speaker.avatar_alt", { name: speaker.displayName })}
      />
      {/* The name takes the rest of the line. Sized to its own text, Chrome
          painted an ellipsis on a fractional width ("Paul" as "P…"). */}
      <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap">
        {speaker.displayName}
      </span>
    </span>
  );
}
