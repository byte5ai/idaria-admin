"use client";

import { useTranslations } from "next-intl";

import { Hint, Stack, Status } from "@/components/ui";
import type { AgentReachDto } from "@/lib/core/agents";

import { reachLineOf } from "./agent-reach-lines";

/**
 * #2054, spec 2042 §5.7: one line on what an agent reaches through its
 * grants. Computed by the middleware; absent on an older one. #2423: the
 * instance default reaches the base modules only (ADR-0366), its stored
 * grants are named as not in effect; kernel capabilities follow the systems.
 */
export function AgentReachSummary({
  reach,
}: {
  reach: AgentReachDto | null | undefined;
}) {
  const t = useTranslations("agent_reach");
  if (reach === undefined) return null;
  const line = reachLineOf(reach);
  if (line.kind === "unavailable") {
    return <Hint>{t("summary.unavailable")}</Hint>;
  }
  if (line.kind === "base_only") {
    return (
      <Stack gap={4}>
        <Hint>{t("summary.base_only")}</Hint>
        {line.inactive.length > 0 && (
          <>
            <Status tone="warn" size={12}>
              {t("summary.inactive", { count: line.inactive.length })}
            </Status>
            {/* The names wrap; a status line does not. */}
            <Hint>{line.inactive.join(", ")}</Hint>
          </>
        )}
      </Stack>
    );
  }
  const systems =
    line.count === 0
      ? t("summary.none")
      : t("summary.some", {
          count: line.count,
          total: line.total,
          reads: line.reads,
          writes: line.writes,
        });
  const text =
    line.capabilities.length > 0
      ? t("summary.with_capabilities", {
          summary: systems,
          capabilities: line.capabilities.join(", "),
        })
      : systems;
  return line.broad ? (
    <Status tone="warn" size={12}>
      {t("summary.broad", { summary: text })}
    </Status>
  ) : (
    <Hint>{text}</Hint>
  );
}
