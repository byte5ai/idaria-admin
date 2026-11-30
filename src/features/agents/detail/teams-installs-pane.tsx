"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  ConfirmAction,
  ErrorBlock,
  Hint,
  InlineNotice,
  Pane,
  Skeleton,
  Stack,
  Status,
  Table,
  TableScroll,
  Td,
  Th,
} from "@/components/ui";
import {
  getAgentTeams,
  installAgentTeam,
  type InstalledTeamDto,
  parseInstalledTargetKind,
  parseInstalledTeamName,
  TEAMS_ASSIGNMENT_CAPABILITY_KEYS,
  uninstallAgentTeam,
} from "@/lib/core/agents";
import {
  classifyKnownTeamsTarget,
  isSubmittableTarget,
} from "@/lib/core/teams-install-target";
import { useResource } from "@/lib/use-resource";

import { errorCodeOf, useErrorText } from "../shared/use-error-text";
import { type TeamsTarget, TeamsTargetField } from "./teams-target-field";
import { useTeamsTargets } from "./use-teams-targets";

const CONSENT_TONE = {
  granted: "ok",
  missing: "warn",
  unknown: "rest",
} as const;

function kindKey(team: InstalledTeamDto) {
  return parseInstalledTargetKind(team).replaceAll("-", "_");
}

/** Which teams and chats the app sits in. Provisioning data, not live Teams. */
export function TeamsInstallsPane({
  slug,
  version,
}: {
  slug: string;
  /** Bumped by the identity pane so both views re-read together. */
  version: string;
}) {
  const t = useTranslations("orchestrators");
  const format = useFormatter();
  const errorText = useErrorText("teams_install.errors");
  const teams = useResource(() => getAgentTeams(slug), [slug, version]);
  const targets = useTeamsTargets(slug);
  const [target, setTarget] = useState<TeamsTarget>({ id: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);

  if (teams.error !== undefined && !teams.data) {
    const code = errorCodeOf(teams.error);
    if (code === "teams_identity_not_found") {
      return (
        <Pane title={t("teams_install.heading")} pad={20}>
          <Hint>{t("teams_install.no_identity")}</Hint>
        </Pane>
      );
    }
    if (
      code === "teams_identity_unavailable" ||
      code === "teams_provisioner_unavailable"
    ) {
      return (
        <InlineNotice tone="warn" title={t(`teams_install.notice.${code}`)} />
      );
    }
    return (
      <ErrorBlock
        title={t("teams_install.heading")}
        what={errorText(teams.error)}
        error={teams.error}
        onRetry={() => void teams.reload()}
      />
    );
  }
  if (!teams.data) return <Skeleton height={200} />;

  const data = teams.data;
  const capabilities = data.capabilities;
  const pendingId = data.pending_team_id;
  const classified = classifyKnownTeamsTarget(target.id, target.known);
  const chatTarget =
    classified.kind === "group-chat" || classified.kind === "one-on-one-chat";
  const chatBlocked = chatTarget && !capabilities.chat_install;
  const canInstall =
    capabilities.install &&
    pendingId === null &&
    !data.running &&
    (data.teams.length === 0 || capabilities.multi_team);
  const ready = canInstall && isSubmittableTarget(classified) && !chatBlocked;

  async function install() {
    setBusy(true);
    setError(null);
    setReceipt(null);
    await installAgentTeam(slug, target.id.trim(), target.known?.kind)
      .then(async (result) => {
        setReceipt(
          t(
            result.already_installed
              ? "teams_install.already_installed"
              : "teams_install.install_started",
            { teamId: result.team_id },
          ),
        );
        setTarget({ id: "" });
        await teams.reload();
      })
      .catch((cause: unknown) => setError(errorText(cause)));
    setBusy(false);
  }

  const missing = TEAMS_ASSIGNMENT_CAPABILITY_KEYS.filter(
    (key) => !capabilities[key],
  );

  return (
    <Stack gap={16}>
      <Pane
        title={t("teams_install.consent_heading")}
        actions={
          <Button
            size={32}
            variant="ghost"
            icon="refresh"
            onClick={() => void teams.reload()}
          >
            {t("teams_install.refresh")}
          </Button>
        }
        pad={20}
        gap={8}
      >
        <Stack gap={8}>
          <Status tone={CONSENT_TONE[data.consent.status]}>
            {t(`teams_install.consent_status.${data.consent.status}`)}
          </Status>
          {data.consent.missing_scopes.length > 0 && (
            <Hint>
              {t("teams_install.consent_scopes", {
                count: data.consent.missing_scopes.length,
                scopes: data.consent.missing_scopes.join(", "),
              })}
            </Hint>
          )}
          <Hint>
            {t(`teams_install.consent_source.${data.consent.source}`)}
          </Hint>
        </Stack>
      </Pane>
      <Pane
        flush
        title={t("teams_install.installed_heading")}
        description={t("teams.installs_source")}
      >
        {data.teams.length === 0 ? (
          <div className="p-18">
            <Hint>{t("teams_install.installed_empty")}</Hint>
          </div>
        ) : (
          <TableScroll>
            <Table rowHeight={52}>
              <thead>
                <tr>
                  <Th>{t("teams.target")}</Th>
                  <Th className="w-120">{t("teams.target_kind")}</Th>
                  <Th className="w-220">{t("teams.teams_app_id")}</Th>
                  <Th className="w-160">{t("teams.date")}</Th>
                  <Th className="w-120" />
                </tr>
              </thead>
              <tbody>
                {data.teams.map((team) => {
                  const name = parseInstalledTeamName(team);
                  const chat = parseInstalledTargetKind(team) !== "team";
                  const allowed = chat
                    ? capabilities.chat_uninstall
                    : capabilities.uninstall;
                  return (
                    <tr key={team.team_id}>
                      <Td strong>
                        <div className="flex flex-col gap-2">
                          <span className="text-14 font-medium text-ink">
                            {name ?? t("teams.name_unresolved")}
                          </span>
                          <Code size={12} color="meta">
                            {team.team_id}
                          </Code>
                        </div>
                      </Td>
                      <Td>{t(`teams_install.target_kind.${kindKey(team)}`)}</Td>
                      <Td>
                        {team.teams_app_id ? (
                          <Code size={12} color="text">
                            {team.teams_app_id}
                          </Code>
                        ) : (
                          <Hint>{t("teams_install.app_id_none")}</Hint>
                        )}
                      </Td>
                      <Td>
                        {team.installed_at
                          ? format.dateTime(new Date(team.installed_at), {
                              dateStyle: "short",
                              timeStyle: "short",
                            })
                          : t("teams_install.installed_at_unknown")}
                      </Td>
                      <Td>
                        <ConfirmAction
                          level={1}
                          tone="warn"
                          title={t("teams_install.uninstall_title")}
                          confirmLabel={t("teams_install.uninstall_confirm")}
                          onConfirm={() =>
                            uninstallAgentTeam(slug, team.team_id).then(
                              async (result) => {
                                setReceipt(
                                  t(
                                    result.already_absent
                                      ? "teams_install.uninstall_already_absent"
                                      : "teams_install.uninstalled",
                                    { teamId: team.team_id },
                                  ),
                                );
                                await teams.reload();
                              },
                            )
                          }
                          trigger={({ start, busy: removing }) => (
                            <Button
                              size={32}
                              variant="danger"
                              disabled={!allowed || data.running}
                              loading={removing}
                              onClick={start}
                            >
                              {t("teams_install.uninstall")}
                            </Button>
                          )}
                        >
                          {name
                            ? t("teams_install.uninstall_body_named", {
                                teamName: name,
                                teamId: team.team_id,
                              })
                            : t("teams_install.uninstall_body", {
                                teamId: team.team_id,
                              })}
                        </ConfirmAction>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </TableScroll>
        )}
      </Pane>
      {pendingId !== null && (
        <InlineNotice
          tone="info"
          title={t(
            data.running
              ? "teams_install.pending_hint"
              : "teams_install.pending_stopped_hint",
            { teamId: pendingId },
          )}
        />
      )}
      <Pane title={t("teams_install.install_heading")} pad={20} gap={16}>
        <Stack gap={16}>
          {capabilities.install && (
            <TeamsTargetField
              slug={slug}
              targets={targets.data}
              loading={targets.loading}
              value={target}
              disabled={busy || !canInstall}
              onChange={setTarget}
            />
          )}
          {chatBlocked && (
            <InlineNotice
              tone="warn"
              title={t("teams_install.chat_install_unsupported")}
            />
          )}
          {!data.provisioner_installed && (
            <Hint>{t("teams_install.provisioner_missing")}</Hint>
          )}
          {missing.map((key) => (
            <Hint key={key}>
              <span title={capabilities.unsupported_reason[key]}>
                {t(`teams_install.unsupported.${key}`)}
              </span>
            </Hint>
          ))}
          {error && <ErrorBlock what={error} />}
          {receipt && <Hint>{receipt}</Hint>}
          {capabilities.install && (
            <div>
              <Button
                disabled={!ready}
                loading={busy}
                onClick={() => void install()}
              >
                {t("teams_install.install")}
              </Button>
            </div>
          )}
        </Stack>
      </Pane>
    </Stack>
  );
}
