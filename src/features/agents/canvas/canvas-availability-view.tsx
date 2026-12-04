"use client";

import { useTranslations } from "next-intl";

import { Hint, KeyValueRow, Mono, Stack, TextLink } from "@/components/ui";
import type { AgentAvailability } from "@/lib/core/agent-availability";
import type { OperatorAgentDto } from "@/lib/core/agents";
import { useResource } from "@/lib/use-resource";

import { availabilityStanding, leadReach } from "./canvas-availability";
import { accessOf } from "./canvas-model";
import { channelTypeLabel } from "./canvas-nodes";
import { getAgentTeam, type TeamAsking, teamAsking } from "./canvas-team-api";

/**
 * Who may use an agent and in which channels, in full: every person and role
 * by its reference, every channel by name.
 */
export function AvailabilityRows({
  availability,
}: {
  availability: AgentAvailability;
}) {
  const t = useTranslations("agent_org");
  const { everyone, principals, channels } = availability;
  return (
    <div className="flex flex-col">
      <KeyValueRow label={t("availability.who")}>
        {everyone ? (
          t("availability.everyone")
        ) : principals.length === 0 ? (
          t("availability.no_one")
        ) : (
          <span className="flex flex-col items-end gap-2">
            {principals.map((principal) => (
              <Mono key={principal} size={13}>
                {principal}
              </Mono>
            ))}
          </span>
        )}
      </KeyValueRow>
      <KeyValueRow label={t("availability.channels")}>
        {channels === null
          ? t("availability.all_channels")
          : channels.length === 0
            ? t("availability.no_channel")
            : channels.map(channelTypeLabel).join(", ")}
      </KeyValueRow>
    </div>
  );
}

/** The kernel's reasons a lead cannot ask, as the team line words them. */
const BLOCKED: readonly TeamAsking[] = [
  "default_lead",
  "lead_not_active",
  "member_not_active",
  "archetype",
  "not_ready",
];

/**
 * An agent's availability in the inspector, worded for the team it stands
 * in: a member nobody may use directly is reached over its lead, and whoever
 * may use a lead reaches its team as well.
 */
export function AgentAvailabilitySummary({
  agent,
  lead,
  members,
  leadIsDefault,
  href,
}: {
  agent: OperatorAgentDto;
  lead: OperatorAgentDto | null;
  /** Names of the agents this one leads. */
  members: readonly string[];
  /** Whether the lead is the instance's default agent. */
  leadIsDefault: boolean;
  /** Where the availability is edited. */
  href: string;
}) {
  const t = useTranslations("agent_org");
  const leadSlug = lead?.slug ?? null;
  // The kernel says whether the lead can ask this member at all.
  const leadTeam = useResource(
    () => (leadSlug ? getAgentTeam(leadSlug) : Promise.resolve(null)),
    [leadSlug, agent.slug],
  );
  const access = accessOf(agent);
  const asking =
    lead === null || leadTeam.loading
      ? null
      : teamAsking(leadTeam.data, agent.slug, leadIsDefault);
  const reach =
    lead === null ? null : { access: accessOf(lead), asking: asking };
  const standing = availabilityStanding(access, reach);
  const names = { name: agent.name, lead: lead?.name ?? "" };
  const overLead = reach !== null && leadReach(reach) === "open";
  return (
    <Stack gap={8}>
      <span className="text-13 font-medium text-ink">
        {t("availability.title")}
      </span>
      {standing === "direct" && agent.availability ? (
        <AvailabilityRows availability={agent.availability} />
      ) : (
        standing !== "unreported" && (
          <div className="flex flex-col">
            <KeyValueRow label={t("availability.who")}>
              {t(
                standing === "via_lead"
                  ? "availability.standing_via_lead"
                  : standing === "nobody"
                    ? "availability.no_one"
                    : "availability.standing_not_direct",
                names,
              )}
            </KeyValueRow>
          </div>
        )
      )}
      {standing === "unreported" && <Hint>{t("availability.unreported")}</Hint>}
      {standing === "via_lead" && (
        <Hint>{t("availability.via_lead_hint", names)}</Hint>
      )}
      {standing === "direct" && overLead && (
        <Hint>{t("availability.also_via_lead", names)}</Hint>
      )}
      {standing === "lead_unused" && (
        <Hint>{t("availability.lead_unused_hint", names)}</Hint>
      )}
      {standing === "lead_cannot_ask" && (
        <Hint>
          {t("availability.lead_cannot_ask_hint", {
            ...names,
            reason:
              asking !== null && BLOCKED.includes(asking)
                ? t(`team.asking_${asking}`)
                : t("team.asking_not_ready"),
          })}
        </Hint>
      )}
      {standing === "nobody" && (
        <Hint>
          {t(
            members.length > 0
              ? "availability.nobody_lead_hint"
              : "availability.nobody_hint",
            { ...names, members: members.join(", ") },
          )}
        </Hint>
      )}
      {standing === "direct" && members.length > 0 && (
        <Hint>
          {t("availability.team_hint", {
            ...names,
            members: members.join(", "),
          })}
        </Hint>
      )}
      <TextLink href={href} icon="arrow-right">
        {t("availability.edit")}
      </TextLink>
    </Stack>
  );
}
