"use client";

import { useTranslations } from "next-intl";

import { Hint, Status } from "@/components/ui";
import type { AgentReachDto } from "@/lib/core/agents";

/**
 * #2054, spec 2042 §5.7: one line on what an agent reaches through its
 * grants. Computed by the middleware; absent on an older one.
 */
export function AgentReachSummary({
  reach,
}: {
  reach: AgentReachDto | null | undefined;
}) {
  const t = useTranslations("agent_reach");
  if (reach === undefined) return null;
  if (reach === null) return <Hint>{t("summary.unavailable")}</Hint>;
  const reads = reach.systems.filter((system) => system.read).length;
  const writes = reach.systems.filter((system) => system.write).length;
  const text =
    reach.systems.length === 0
      ? t("summary.none")
      : t("summary.some", {
          count: reach.systems.length,
          total: reach.connected_systems,
          reads,
          writes,
        });
  return reach.broad ? (
    <Status tone="warn" size={12}>
      {t("summary.broad", { summary: text })}
    </Status>
  ) : (
    <Hint>{text}</Hint>
  );
}
