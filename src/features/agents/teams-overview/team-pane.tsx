"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import {
  Button,
  ConfirmAction,
  ErrorBlock,
  Menu,
  NotAvailable,
  Pane,
  Skeleton,
  Table,
  TableScroll,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import type { OperatorAgentDto } from "@/lib/core/agents";

import { rowProps } from "../../privacy/row-props";
import { AgentAvatar } from "../../workbench/agent-avatar";
import {
  getAgentTeam,
  parseTeamErrorCode,
  removeTeamMember,
} from "../canvas/canvas-team-api";
import { type Program, programsFor } from "../create/create-logic";
import { holdsBaseModulesOnly } from "../shared/agent-reach-lines";
import { AgentStatus } from "../shared/agent-status";

/** Capabilities named in a row; the rest is counted. */
const NAMED = 3;

/** `undefined` while the catalogue loads, `null` when it failed. */
export type Programs = ReturnType<typeof programsFor> | null | undefined;

const agentHref = (slug: string) => `/agents/all/${encodeURIComponent(slug)}`;

function MemberPrograms({
  agent,
  programs,
}: {
  agent: OperatorAgentDto;
  programs: Programs;
}) {
  const t = useTranslations("agent_teams");
  const tCreate = useTranslations("agent_create");
  if (programs === undefined) return <Skeleton width="60%" />;
  if (programs === null) return <NotAvailable />;
  // The default agent holds the base modules only, whatever its rows say.
  const enabled = new Set(
    holdsBaseModulesOnly(agent)
      ? []
      : agent.plugins.filter((item) => item.enabled).map((item) => item.id),
  );
  const names = programs
    .filter((program) => enabled.has(program.id))
    .map((program: Program) =>
      program.textKey
        ? tCreate(`program.${program.textKey}_name`)
        : program.name,
    );
  if (names.length === 0) {
    return <span className="text-meta">{t("member.no_capabilities")}</span>;
  }
  const rest = names.slice(NAMED);
  return (
    <span>
      {names.slice(0, NAMED).join(", ")}
      {rest.length > 0 && (
        <span className="text-meta tabular-nums" title={rest.join(", ")}>
          {" "}
          {t("member.more", { count: rest.length })}
        </span>
      )}
    </span>
  );
}

export function TeamPane({
  lead,
  members,
  programs,
  avatarOf,
  onAddMember,
  onAddCapability,
  onChanged,
}: {
  lead: OperatorAgentDto;
  members: readonly OperatorAgentDto[];
  programs: Programs;
  avatarOf: (slug: string) => string | null | undefined;
  onAddMember: () => void;
  onAddCapability: (member: OperatorAgentDto) => void;
  onChanged: () => Promise<void>;
}) {
  const t = useTranslations("agent_teams");
  const tOrg = useTranslations("agent_org");
  const router = useRouter();

  const remove = (member: OperatorAgentDto) =>
    getAgentTeam(lead.slug)
      .then((team) => removeTeamMember(lead.slug, member.slug, team.revision))
      .then(() => onChanged());

  return (
    <Pane
      flush
      title={
        <>
          <AgentAvatar name={lead.name} url={avatarOf(lead.slug)} />
          <Link
            href={agentHref(lead.slug)}
            className={`text-ink no-underline hover:underline ${lead.status === "enabled" ? "" : "opacity-[.55]"}`}
          >
            {lead.name}
          </Link>
          <AgentStatus agent={lead} quiet />
        </>
      }
      description={lead.description || undefined}
      actions={
        <Button size={32} icon="plus" onClick={onAddMember}>
          {tOrg("team.add_member")}
        </Button>
      }
    >
      <TableScroll>
        <Table rowHeight={52}>
          <thead>
            <tr>
              <Th>{t("table.member")}</Th>
              <Th>{t("table.capabilities")}</Th>
              <Th className="w-60" />
            </tr>
          </thead>
          <tbody>
            {members.map((member) => (
              <Tr
                key={member.slug}
                muted={member.status !== "enabled"}
                {...rowProps(() => router.push(agentHref(member.slug)))}
              >
                <Td strong>
                  <div className="flex items-center gap-12">
                    <AgentAvatar
                      name={member.name}
                      url={avatarOf(member.slug)}
                    />
                    <div className="flex min-w-0 flex-col gap-2">
                      <span className="text-14 font-medium text-ink">
                        {member.name}
                      </span>
                      {member.description && (
                        <span className="line-clamp-1 text-13 font-normal text-meta">
                          {member.description}
                        </span>
                      )}
                      <AgentStatus agent={member} quiet />
                    </div>
                  </div>
                </Td>
                <Td>
                  <MemberPrograms agent={member} programs={programs} />
                </Td>
                <Td>
                  {/* The row opens the agent; its controls must not. */}
                  <div onClick={(event) => event.stopPropagation()}>
                    <ConfirmAction
                      level={1}
                      title={tOrg("team.remove_title", {
                        member: member.name,
                        lead: lead.name,
                      })}
                      confirmLabel={tOrg("team.remove")}
                      onConfirm={() => remove(member)}
                      renderError={(error) => {
                        const code = parseTeamErrorCode(error);
                        return (
                          <ErrorBlock
                            error={error}
                            what={code ? tOrg(`team.error.${code}`) : undefined}
                          />
                        );
                      }}
                      trigger={({ start }) => (
                        <Menu
                          label={t("member.actions", { name: member.name })}
                          items={[
                            {
                              label: t("member.open"),
                              href: agentHref(member.slug),
                            },
                            {
                              label: t("member.add_capability"),
                              onSelect: () => onAddCapability(member),
                            },
                            {
                              label: tOrg("team.remove"),
                              danger: true,
                              onSelect: start,
                            },
                          ]}
                        />
                      )}
                    >
                      {tOrg("team.remove_body", {
                        member: member.name,
                        lead: lead.name,
                      })}
                    </ConfirmAction>
                  </div>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </TableScroll>
    </Pane>
  );
}
