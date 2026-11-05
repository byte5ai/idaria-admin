"use client";

import { useFormatter, useTranslations } from "next-intl";

import {
  AgentDot,
  formatClock,
  Status,
  TextLink,
  useNow,
} from "@/components/ui";
import type { Message } from "@/lib/core/chat-sessions";

import { STUCK_AFTER_MS } from "./chat-model";

/** Only while a turn runs: where omadia stands and what it spent so far. */
export function LivenessRow({
  message,
  onStop,
}: {
  message: Message;
  onStop: () => void;
}) {
  const t = useTranslations("workbench");
  const format = useFormatter();
  const now = useNow(1000);
  const { liveness, tokensPerSec, lastUsage } = message;
  const elapsed = now === null ? 0 : (now - message.startedAt) / 1000;
  const gap = liveness?.sinceLastActivityMs ?? 0;
  const stuck = gap > STUCK_AFTER_MS;
  const parts = [t("live.elapsed", { time: formatClock(elapsed) })];
  if (liveness?.phase) parts.push(t(`live.phase.${liveness.phase}`));
  const tokens = liveness?.tokensThisIter ?? 0;
  if (tokens > 0) parts.push(t("live.tokens", { count: tokens }));
  if (tokensPerSec) {
    parts.push(
      t("live.rate", {
        rate: format.number(tokensPerSec, { maximumFractionDigits: 1 }),
      }),
    );
  }
  if (lastUsage && lastUsage.cacheReadInputTokens > 0) {
    parts.push(t("live.cache", { count: lastUsage.cacheReadInputTokens }));
  }
  if (liveness) {
    parts.push(t("live.iteration", { iteration: liveness.iteration }));
    parts.push(
      t("live.activity", {
        seconds: format.number(gap / 1000, { maximumFractionDigits: 1 }),
      }),
    );
    if (liveness.toolCallsThisIter > 0) {
      parts.push(t("live.tools", { count: liveness.toolCallsThisIter }));
    }
  }
  return (
    <div className="flex items-start gap-8 text-12 text-meta tabular-nums">
      <AgentDot size={18} />
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-8 gap-y-2 pt-1">
        <span>{parts.join(" · ")}</span>
        {stuck && (
          <Status tone="warn" size={12}>
            {t("live.stuck")}
          </Status>
        )}
        {stuck && <TextLink onClick={onStop}>{t("button.stop")}</TextLink>}
      </div>
    </div>
  );
}
