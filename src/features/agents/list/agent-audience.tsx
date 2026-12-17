"use client";

import { useTranslations } from "next-intl";

import { Status } from "@/components/ui";
import { reachesAnybody } from "@/lib/core/agent-availability";
import type { OperatorAgentDto } from "@/lib/core/agents";

/** Who may use the agent, in words; a warning when that is nobody. */
export function AgentAudience({
  agent,
}: {
  agent: Pick<OperatorAgentDto, "availability" | "status">;
}) {
  const t = useTranslations("agents_index");
  const availability = agent.availability;
  // An older middleware does not report it: nothing is claimed.
  if (!availability) return null;
  if (!reachesAnybody(availability)) {
    return (
      <Status tone={agent.status === "enabled" ? "warn" : "rest"}>
        {t("audience.nobody")}
      </Status>
    );
  }
  const groups = availability.principals.filter((entry) =>
    entry.startsWith("role:"),
  ).length;
  const people = availability.principals.length - groups;
  const who = availability.everyone
    ? t("audience.everyone")
    : [
        people > 0 && t("audience.people", { count: people }),
        groups > 0 && t("audience.groups", { count: groups }),
      ]
        .filter(Boolean)
        .join(", ");
  return (
    <span className="text-13 text-text">
      {availability.channels === null
        ? who
        : t("audience.only_in", {
            who,
            channels: availability.channels.join(", "),
          })}
    </span>
  );
}
