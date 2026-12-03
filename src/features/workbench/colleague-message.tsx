"use client";

import { Hint } from "@/components/ui";
import type { MessageContribution } from "@/lib/core/chat-sessions";

import { AnswerProse } from "./answer-prose";
import { SpeakerLine } from "./speaker-line";

/**
 * ADR 0379 — a consulted agent speaks for itself: its answer is a message of
 * its own, with its own avatar and name, not a block in the asking agent's.
 */
export function ColleagueMessage({
  contribution,
}: {
  contribution: MessageContribution;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-18">
      <SpeakerLine speaker={contribution.speaker} />
      {contribution.status === "failed" ? (
        <Hint>{contribution.text}</Hint>
      ) : (
        <AnswerProse source={contribution.text} />
      )}
    </div>
  );
}
