"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  Button,
  CopyButton,
  ErrorBlock,
  Fact,
  FactGrid,
  Hint,
  InlineNotice,
  Mono,
  Pane,
  Pre,
  ProcessChain,
  type ProcessStep,
  Row,
  Skeleton,
  Stack,
  Status,
  type StatusTone,
  Table,
  TableScroll,
  Td,
  TextLink,
  Th,
} from "@/components/ui";
import {
  agentTeamsPackageUrl,
  getAgentTeamsIdentity,
  isTerminalTeamsProvisioningState,
  parseTeamsIdentityLastErrorDetail,
  provisionAgentTeamsIdentity,
  type TeamsBotsSyncState,
  type TeamsIdentityLastErrorDetailDto,
  type TeamsIdentityStatusDto,
} from "@/lib/core/agents";
import {
  formatTeamsBotsConfig,
  isKnownEventDetail,
  type LocalizedMessage,
  needsTenantSignIn,
  parseTeamsIdentityEnvelope,
  parseTeamsProvisioningEvents,
  summarizeProvisioningRun,
  teamsBotConfigMessages,
  teamsIdentityErrorLink,
  teamsIdentityErrorMessages,
  type TeamsIdentityView,
  type TeamsProvisioningEventStatus,
  type TeamsProvisioningEventView,
  type TeamsProvisioningRunSummary,
  type TeamsProvisioningState,
} from "@/lib/core/teams-identity";
import { useResource } from "@/lib/use-resource";

import { errorCodeOf, snakeKey, useErrorText } from "../shared/use-error-text";
import { TeamsCreatePane } from "./teams-create-pane";
import { TeamsInstallsPane } from "./teams-installs-pane";
import { TeamsResetPane } from "./teams-reset-pane";

const POLL_MS = 3000;
const CHAIN = [
  "app_registered",
  "bot_created",
  "package_built",
  "catalog_uploaded",
  "installed",
] as const;

const SYNC_TONE: Record<TeamsBotsSyncState, StatusTone> = {
  synced: "ok",
  missing: "warn",
  out_of_sync: "warn",
  plugin_not_installed: "warn",
  unreadable: "warn",
  not_applicable: "rest",
  unknown: "rest",
};

const EVENT_TONE: Record<TeamsProvisioningEventStatus, StatusTone> = {
  started: "neutral",
  progress: "neutral",
  retrying: "neutral",
  succeeded: "neutral",
  failed: "warn",
};

function reachedSteps(
  state: TeamsProvisioningState,
  summary: TeamsProvisioningRunSummary,
): number {
  const index = CHAIN.indexOf(state as (typeof CHAIN)[number]);
  if (index >= 0) return index + 1;
  // `failed` keeps no position of its own: the event log knows how far it got.
  return CHAIN.filter((step) => summary.completedSteps.has(step)).length;
}

function useLocalized() {
  const t = useTranslations("orchestrators");
  return useCallback(
    (message: LocalizedMessage) =>
      t(`teams_identity.${snakeKey(message.key)}`, { ...message.values }),
    [t],
  );
}

function LastErrorPane({
  detail,
  state,
  since,
}: {
  detail: TeamsIdentityLastErrorDetailDto;
  state: TeamsProvisioningState;
  since: string | null;
}) {
  const t = useTranslations("orchestrators");
  const localized = useLocalized();
  const [technical, setTechnical] = useState(false);
  const parked = !isTerminalTeamsProvisioningState(state);
  const warning = parked || detail.code === "config_sync_failed";
  const [what, ...others] = teamsIdentityErrorMessages(detail);
  // `next` already says that the run waits and nothing is lost.
  const rest = others.filter(
    (message) =>
      detail.code !== "delegated_sign_in_required" ||
      !message.key.endsWith("keepsProgress"),
  );
  const link = teamsIdentityErrorLink(detail);

  return (
    <Pane
      title={t("teams.last_error")}
      description={parked ? t("teams.parked") : undefined}
      tone={warning ? "warn" : "down"}
      pad={20}
      gap={16}
    >
      <Stack>
        {what && (
          <span className="text-15 font-medium text-ink">
            {localized(what)}
          </span>
        )}
        {rest.map((message) => (
          <p key={message.key} className="m-0 text-14 leading-[1.5] text-text">
            {localized(message)}
          </p>
        ))}
        <Row gap={14}>
          {needsTenantSignIn(detail) && (
            <Button
              size={32}
              variant="primary"
              href="/access/auth#teams"
              iconRight="arrow-right"
            >
              {t("teams.open_sign_in")}
            </Button>
          )}
          {link && (
            <TextLink href={link.href} external>
              {t(`teams_identity.${snakeKey(link.labelKey)}`)}
            </TextLink>
          )}
          <TextLink
            icon="chevron-down"
            onClick={() => setTechnical((open) => !open)}
          >
            {t("teams.technical")}
          </TextLink>
        </Row>
        {technical && (
          <span className="font-mono text-12 wrap-anywhere text-meta">
            {detail.raw}
          </span>
        )}
        <Hint>
          {t.rich("teams.error_line", {
            code: () => (
              <Mono size={13} color="text">
                {detail.code}
              </Mono>
            ),
            since: since ?? "–",
          })}
        </Hint>
      </Stack>
    </Pane>
  );
}

function ConfigPane({ view }: { view: TeamsIdentityView }) {
  const t = useTranslations("orchestrators");
  const localized = useLocalized();
  const messages = teamsBotConfigMessages(view);
  const block = view.teamsBot ? formatTeamsBotsConfig([view.teamsBot]) : null;
  const state = view.botsSync.state;

  return (
    <Pane title={t("teams.config_title")} pad={20} gap={16}>
      <Stack>
        {block ? (
          <>
            <Row gap={12}>
              <Status tone={SYNC_TONE[state]}>
                {t(`teams.sync.${state}`)}
              </Status>
              {messages[0] && <Hint>{localized(messages[0])}</Hint>}
            </Row>
            <Pre>{block}</Pre>
            <Row gap={12}>
              <CopyButton value={block} />
              <Hint>{t("teams.config_ref_note")}</Hint>
            </Row>
            {state !== "synced" && state !== "missing" && messages[1] && (
              <Hint>{localized(messages[1])}</Hint>
            )}
          </>
        ) : (
          messages[0] && <Hint>{localized(messages[0])}</Hint>
        )}
      </Stack>
    </Pane>
  );
}

function ActivityPane({
  events,
  polling,
  onRefresh,
}: {
  events: readonly TeamsProvisioningEventView[];
  polling: boolean;
  onRefresh: () => void;
}) {
  const t = useTranslations("orchestrators");
  const format = useFormatter();

  function note(event: TeamsProvisioningEventView): string {
    if (event.detail === null) return "–";
    return isKnownEventDetail(event.detail)
      ? t(`teams_identity.timeline.details.${event.detail}`)
      : t("teams_identity.timeline.detail_unknown", { detail: event.detail });
  }

  return (
    <Pane
      flush
      title={t("teams.activity")}
      description={t(
        polling ? "teams.activity_polling" : "teams.activity_hint",
      )}
      actions={
        <Button size={32} variant="ghost" icon="refresh" onClick={onRefresh}>
          {t("teams_identity.refresh")}
        </Button>
      }
    >
      {events.length === 0 ? (
        <div className="p-18">
          <Hint>{t("teams_identity.timeline.empty")}</Hint>
        </div>
      ) : (
        <TableScroll>
          <Table rowHeight={44}>
            <thead>
              <tr>
                <Th>{t("teams.column_time")}</Th>
                <Th>{t("teams.column_step")}</Th>
                <Th>{t("teams.column_status")}</Th>
                <Th>{t("teams.column_note")}</Th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id}>
                  <Td strong>
                    <Mono size={13}>
                      {format.dateTime(event.at, {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })}
                    </Mono>
                  </Td>
                  <Td>{t(`teams.step.${event.step}`)}</Td>
                  <Td>
                    <Status tone={EVENT_TONE[event.status]}>
                      {t(`teams.event.${event.status}`)}
                    </Status>
                  </Td>
                  <Td>{note(event)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableScroll>
      )}
    </Pane>
  );
}

function Ready({
  slug,
  dto,
  reload,
}: {
  slug: string;
  dto: TeamsIdentityStatusDto;
  reload: () => Promise<void>;
}) {
  const t = useTranslations("orchestrators");
  const format = useFormatter();
  const errorText = useErrorText("teams_identity.route_errors");
  const view = useMemo(() => parseTeamsIdentityEnvelope(dto), [dto]);
  const events = useMemo(
    () => parseTeamsProvisioningEvents(dto.provisioning_events),
    [dto.provisioning_events],
  );
  const summary = useMemo(() => summarizeProvisioningRun(events), [events]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const state = view?.state ?? "pending";
  const terminal = isTerminalTeamsProvisioningState(state);
  const running = dto.running;
  const detail = parseTeamsIdentityLastErrorDetail(
    dto.identity.last_error_detail,
    dto.identity.last_error,
  );
  const target = dto.identity.team_id;
  const failed = state === "failed";
  const parked = !terminal && detail !== null;
  const reached = reachedSteps(state, summary);

  const updated = dto.identity.updated_at
    ? format.dateTime(new Date(dto.identity.updated_at), {
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  const steps: ProcessStep[] = CHAIN.map((step, index) => {
    const label = t(`teams.step.${step}`);
    if (index < reached) return { label, state: "done" };
    if (index !== reached) return { label, state: "pending" };
    if (failed) return { label, state: "failed", meta: t("teams.step_failed") };
    const startedAt =
      summary.activeStep === step ? summary.startedAt?.getTime() : undefined;
    return {
      label,
      state: "current",
      ...(startedAt ? { startedAt } : {}),
      ...(parked ? { meta: t("teams.step_parked") } : {}),
    };
  });

  const retry = running ? summary.retry : null;
  const activity =
    running && summary.activeStep
      ? t("teams_identity.timeline.active_step", {
          step: t(`teams.step.${summary.activeStep}`),
        })
      : !summary.runStarted
        ? t("teams_identity.timeline.never_started")
        : summary.runFinished
          ? t("teams_identity.timeline.finished")
          : running
            ? t("teams_identity.timeline.working")
            : null;

  async function rerun() {
    if (!target) return;
    setBusy(true);
    setError(null);
    await provisionAgentTeamsIdentity(slug, { team_id: target })
      .then(() => reload())
      .catch((cause: unknown) => setError(errorText(cause)));
    setBusy(false);
  }

  const notYet = (
    <span className="text-meta">{t("teams_identity.not_yet")}</span>
  );
  const mono = (value: string | null | undefined) =>
    value ? <Mono size={13}>{value}</Mono> : notYet;

  return (
    <>
      {!dto.provisioner_installed && (
        <InlineNotice
          tone="warn"
          title={t("teams_identity.notice.teams_provisioner_unavailable")}
        />
      )}
      <Pane
        title={t("teams.bot_title")}
        description={t("teams.chain_description")}
        pad={20}
        gap={16}
      >
        <Stack>
          <ProcessChain
            steps={steps}
            {...(retry
              ? {
                  retry: {
                    attempt: retry.attempt,
                    max: retry.maxAttempts ?? retry.attempt,
                    ...(retry.retryInMs !== null
                      ? { nextAt: retry.since.getTime() + retry.retryInMs }
                      : {}),
                  },
                }
              : {})}
          />
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-12">
            <Hint>
              {[
                updated && t("teams.last_change", { time: updated }),
                t(running ? "teams.running" : "teams.resting"),
                activity,
              ]
                .filter(Boolean)
                .join(" · ")}
            </Hint>
            {target && (terminal || parked) && (
              <Button
                size={32}
                icon="refresh"
                disabled={running}
                loading={busy}
                onClick={() => void rerun()}
              >
                {t("teams.rerun")}
              </Button>
            )}
          </div>
          {error && <ErrorBlock what={error} />}
        </Stack>
      </Pane>
      {!target && (terminal || state === "pending") && (
        <TeamsCreatePane
          slug={slug}
          retarget
          running={running}
          onStarted={reload}
        />
      )}
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-20">
        <div className="flex min-w-0 flex-col gap-20">
          {detail && (
            <LastErrorPane detail={detail} state={state} since={updated} />
          )}
          <Pane
            title={t("teams.facts")}
            actions={
              <Button
                size={32}
                icon="download"
                href={agentTeamsPackageUrl(slug)}
                external
              >
                {t("teams.package_download")}
              </Button>
            }
            pad={20}
            gap={16}
          >
            <Stack>
              <FactGrid columns={2}>
                <Fact label={t("teams_identity.bot_slug")}>
                  {mono(dto.identity.bot_slug)}
                </Fact>
                <Fact label={t("teams_identity.display_name")}>
                  {dto.identity.display_name || notYet}
                </Fact>
                <Fact label={t("teams.application_id")}>
                  {mono(dto.identity.app_id)}
                </Fact>
                <Fact label={t("teams_identity.tenant_id")}>
                  {mono(dto.identity.tenant_id)}
                </Fact>
                <Fact label={t("teams_identity.teams_app_id")}>
                  {mono(dto.identity.teams_app_id)}
                </Fact>
                <Fact label={t("teams.external_id")}>
                  {mono(dto.identity.teams_app_external_id)}
                </Fact>
              </FactGrid>
            </Stack>
          </Pane>
        </div>
        <div className="flex min-w-0 flex-col gap-20">
          {view && <ConfigPane view={view} />}
          <TeamsResetPane
            slug={slug}
            botSlug={dto.identity.bot_slug}
            state={state}
            running={running}
            onDone={reload}
          />
        </div>
      </div>
      <ActivityPane
        events={events}
        polling={!terminal}
        onRefresh={() => void reload()}
      />
      <TeamsInstallsPane
        slug={slug}
        version={`${state}:${running}:${dto.identity.updated_at ?? ""}`}
      />
    </>
  );
}

export function TeamsTab({ slug }: { slug: string }) {
  const t = useTranslations("orchestrators");
  const errorText = useErrorText("teams_identity.route_errors");
  const identity = useResource(() => getAgentTeamsIdentity(slug), [slug]);
  const { data, error, reload } = identity;

  const code = errorCodeOf(error);
  const absent = code === "teams_identity_not_found";
  const blocked =
    code === "teams_identity_unavailable" ||
    code === "teams_provisioner_unavailable";

  const polling =
    data !== undefined &&
    error === undefined &&
    !isTerminalTeamsProvisioningState(data.state);
  useEffect(() => {
    if (!polling) return;
    const timer = setInterval(() => void reload(), POLL_MS);
    return () => clearInterval(timer);
  }, [polling, reload]);

  if (absent) {
    return (
      <>
        <TeamsCreatePane
          slug={slug}
          retarget={false}
          running={false}
          onStarted={reload}
        />
        <TeamsInstallsPane slug={slug} version="absent" />
      </>
    );
  }
  if (blocked) {
    return (
      <InlineNotice tone="warn" title={t(`teams_identity.notice.${code}`)} />
    );
  }
  if (error !== undefined && !data) {
    return (
      <ErrorBlock
        title={t("teams_identity.heading")}
        what={errorText(error)}
        error={error}
        onRetry={() => void reload()}
      />
    );
  }
  if (!data) return <Skeleton height={320} />;
  return <Ready slug={slug} dto={data} reload={reload} />;
}
