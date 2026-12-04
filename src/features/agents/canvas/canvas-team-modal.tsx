"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ErrorBlock,
  Field,
  Hint,
  InlineNotice,
  Modal,
  Select,
  Stack,
} from "@/components/ui";
import { reachesAnybody } from "@/lib/core/agent-availability";
import { isFacilitatorAgent, type OperatorAgentDto } from "@/lib/core/agents";
import { useResource } from "@/lib/use-resource";

import { broadAvailability } from "./canvas-availability";
import { AvailabilityRows } from "./canvas-availability-view";
import {
  addTeamMember,
  getAgentTeam,
  leadOf,
  parseTeamErrorCode,
  removeTeamMember,
  teamRefusal,
  type TeamRelation,
} from "./canvas-team-api";

/**
 * Puts an agent into the team of a lead. Asked every time and written only
 * on confirmation (ADRs 0238, 0277): a team is a permission, not a drawing.
 * The dialog says what it grants before anything is saved. Either end may be
 * given; the other is picked here, so no dragging is needed.
 */
export function CanvasTeamModal({
  lead: givenLead,
  member: givenMember,
  agents,
  teams,
  defaultSlug,
  errorText,
  onSaved,
  onClose,
}: {
  lead?: string;
  member?: string;
  agents: readonly OperatorAgentDto[];
  teams: readonly TeamRelation[];
  /** The instance's default agent; as a lead it cannot ask over the team. */
  defaultSlug: string | null;
  errorText: (cause: unknown) => string;
  /** After a write: the canvas reads everything again. */
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const t = useTranslations("agent_org");
  const tGlobal = useTranslations("global");
  const [leadSlug, setLeadSlug] = useState(givenLead);
  const [memberSlug, setMemberSlug] = useState(givenMember);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bySlug = (slug: string | undefined) =>
    agents.find((agent) => agent.slug === slug);
  const lead = bySlug(leadSlug);
  const member = bySlug(memberSlug);
  const refusal = teamRefusal(lead, member, teams);
  const formerLead = memberSlug ? leadOf(memberSlug, teams) : null;
  const moves = formerLead !== null && formerLead !== leadSlug;
  const defaultLead = lead !== undefined && lead.slug === defaultSlug;
  // What the assignment hands on: whoever may use the lead reaches the member.
  const broad = lead?.availability
    ? broadAvailability(lead.availability)
    : null;

  // ADR 0277: each write carries the revision the lead's team was read at.
  const leadTeam = useResource(
    () => (leadSlug ? getAgentTeam(leadSlug) : Promise.resolve(null)),
    [leadSlug],
  );
  const formerTeam = useResource(
    () =>
      moves && formerLead ? getAgentTeam(formerLead) : Promise.resolve(null),
    [moves, formerLead],
  );

  /** Who can stand at the open end, with the reason where one cannot. */
  const choices = (end: "lead" | "member") =>
    agents
      .filter((agent) => !isFacilitatorAgent(agent))
      .map((agent) => {
        const reason =
          end === "lead"
            ? teamRefusal(agent, member, teams)
            : teamRefusal(lead, agent, teams);
        return {
          value: agent.slug,
          label: agent.name,
          disabled: reason !== null,
          description: reason ? t(`team.refusal.${reason}`) : undefined,
        };
      });

  async function submit() {
    if (!lead || !member || refusal) return;
    setBusy(true);
    setError(null);
    const failed = await (async () => {
      if (moves && formerLead) {
        await removeTeamMember(
          formerLead,
          member.slug,
          formerTeam.data?.revision,
        );
      }
      await addTeamMember(lead.slug, member.slug, leadTeam.data?.revision);
    })()
      .then(() => false)
      .catch((cause: unknown) => {
        const code = parseTeamErrorCode(cause);
        setError(code ? t(`team.error.${code}`) : errorText(cause));
        return true;
      });
    // Also after a failure: one of two writes may have gone through.
    await onSaved();
    setBusy(false);
    if (failed) {
      await Promise.all([leadTeam.reload(), formerTeam.reload()]);
      return;
    }
    onClose();
  }

  const names = { lead: lead?.name ?? "", members: member?.name ?? "" };
  return (
    <Modal
      open
      width={520}
      onClose={busy ? undefined : onClose}
      title={t("team.assign_title")}
      description={t("team.assign_description")}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {tGlobal("button.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={!lead || !member || refusal !== null}
            loading={busy}
            onClick={() => void submit()}
          >
            {t(moves ? "team.move_submit" : "team.assign_submit")}
          </Button>
        </>
      }
    >
      <Stack gap={16}>
        <Field label={t("team.lead")}>
          <Select
            value={leadSlug}
            onChange={setLeadSlug}
            options={choices("lead")}
            placeholder={t("team.pick_lead")}
            searchable
            disabled={busy || givenLead !== undefined}
          />
        </Field>
        <Field label={t("team.member")}>
          <Select
            value={memberSlug}
            onChange={setMemberSlug}
            options={choices("member")}
            placeholder={t("team.pick_member")}
            searchable
            disabled={busy || givenMember !== undefined}
          />
        </Field>
        {refusal && (
          <InlineNotice tone="info" title={t(`team.refusal.${refusal}`)} />
        )}
        {lead && member && !refusal && (
          <InlineNotice
            tone="info"
            title={t("team.meaning_title", {
              lead: lead.name,
              member: member.name,
            })}
          >
            <Stack gap={8}>
              {!defaultLead && <span>{t("team.meaning", names)}</span>}
              <span>{t("team.meaning_channels", names)}</span>
            </Stack>
          </InlineNotice>
        )}
        {lead && member && !refusal && !defaultLead && lead.availability && (
          <Stack gap={8}>
            <span className="text-13 font-medium text-ink">
              {t("team.access_title", { member: member.name })}
            </span>
            {reachesAnybody(lead.availability) ? (
              <>
                <Hint>{t("team.access_body", names)}</Hint>
                <AvailabilityRows availability={lead.availability} />
              </>
            ) : (
              <Hint>{t("team.access_nobody", names)}</Hint>
            )}
          </Stack>
        )}
        {lead && member && !refusal && !defaultLead && broad && (
          <InlineNotice
            tone="warn"
            title={t(`team.access_broad.${broad}_title`, names)}
          >
            {t(`team.access_broad.${broad}`, names)}
          </InlineNotice>
        )}
        {lead && member && !refusal && defaultLead && (
          <InlineNotice
            tone="warn"
            title={t("team.default_lead_title", { lead: lead.name })}
          >
            {t("team.default_lead", names)}
          </InlineNotice>
        )}
        {lead && member && !refusal && moves && formerLead && (
          <Hint>
            {t("team.move_hint", {
              member: member.name,
              former: bySlug(formerLead)?.name ?? formerLead,
            })}
          </Hint>
        )}
        {error && <ErrorBlock what={error} />}
      </Stack>
    </Modal>
  );
}
