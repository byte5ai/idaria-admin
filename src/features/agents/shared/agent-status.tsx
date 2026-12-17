"use client";

import { useTranslations } from "next-intl";

import { Status } from "@/components/ui";
import type { OperatorAgentDto } from "@/lib/core/agents";

/**
 * Running is the normal case and says nothing. `quiet` is for rows that are
 * greyed out when disabled: the word then stays for screen readers only.
 */
export function AgentStatus({
  agent,
  quiet = false,
}: {
  agent: Pick<OperatorAgentDto, "status" | "active">;
  quiet?: boolean;
}) {
  const t = useTranslations("agents");
  if (agent.status !== "enabled") {
    if (quiet) {
      return <span className="sr-only">{t("status.disabled")}</span>;
    }
    return <Status tone="rest">{t("status.disabled")}</Status>;
  }
  if (agent.active) return null;
  return <Status tone="warn">{t("status.not_running")}</Status>;
}
