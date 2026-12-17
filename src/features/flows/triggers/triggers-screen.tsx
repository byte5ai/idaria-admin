"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  ConfirmAction,
  EmptyState,
  ErrorBlock,
  Fact,
  FactGrid,
  Hint,
  Page,
  PageHeader,
  Pane,
  Pre,
  Row,
  Skeleton,
  Stack,
  Status,
  Table,
  TableScroll,
  TableSkeletonRows,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import {
  endTrigger,
  getTriggerOverview,
  pauseTrigger,
  resumeTrigger,
  type TriggerDto,
  type TriggerOverviewDto,
} from "@/lib/core/triggers";
import { useResource } from "@/lib/use-resource";

import { rowProps } from "../../privacy/row-props";
import { shortDateTime } from "../../shared/date-text";
import { shortCron } from "../cron";
import { pauseReasonKey, scheduleOf, stepKey } from "./trigger-text";

const TRIGGERS_PATH = "/flows/triggers";

type Translate = ReturnType<typeof useTranslations>;

function useMoney() {
  const format = useFormatter();
  return (usd: number) =>
    format.number(usd, { style: "currency", currency: "USD" });
}

function SpendPane({ data }: { data: TriggerOverviewDto }) {
  const t = useTranslations("triggers");
  const usd = useMoney();
  const agents = Object.entries(data.agents);
  return (
    <Pane
      title={t("spend.title")}
      description={t("spend.description")}
      pad={16}
    >
      <Stack gap={16}>
        <FactGrid columns={3}>
          <Fact label={t("spend.instance_spent")}>
            {usd(data.instance.spentUsd)}
          </Fact>
          <Fact label={t("spend.instance_reserved")}>
            {usd(data.instance.reservedUsd)}
          </Fact>
          <Fact label={t("spend.instance_cap")}>
            {usd(data.caps.monthlyInstanceUsd)}
          </Fact>
        </FactGrid>
        {agents.length > 0 && (
          <Stack gap={4}>
            {agents.map(([agentId, spend]) => (
              <span key={agentId} className="text-14 text-text">
                {t("spend.agent", {
                  agent:
                    data.triggers.find((x) => x.agentId === agentId)?.agent ??
                    agentId,
                  spent: usd(spend.spentUsd),
                  cap: usd(data.caps.monthlyAgentUsd),
                })}
              </span>
            ))}
          </Stack>
        )}
        <Hint>
          {t("spend.caps", {
            agent: usd(data.caps.monthlyAgentUsd),
            trigger: usd(data.caps.perTriggerUsd),
            firing: usd(data.caps.perFiringUsd),
          })}
        </Hint>
      </Stack>
    </Pane>
  );
}

function TriggerDetail({ trigger }: { trigger: TriggerDto }) {
  const t = useTranslations("triggers");
  const format = useFormatter();
  const when = (iso: string | null) =>
    iso ? shortDateTime(iso, format) : t("never");
  return (
    <Stack gap={14}>
      <FactGrid columns={3}>
        <Fact label={t("detail.steps")}>
          {trigger.actions.map((step) => t(stepKey(step))).join(" → ") || "—"}
        </Fact>
        <Fact label={t("detail.created")}>
          {when(trigger.createdAt)}
          {" · "}
          <Code color="text">{trigger.createdBy}</Code>
        </Fact>
        <Fact label={t("detail.last_fired")}>{when(trigger.lastFiredAt)}</Fact>
        <Fact label={t("detail.runs")}>
          {t("detail.runs_of", {
            runs: trigger.runs,
            max: trigger.maxRuns ?? 0,
          })}
        </Fact>
        {trigger.lastOutcome && (
          <Fact label={t("detail.last_outcome")}>
            <Code color="text">{trigger.lastOutcome}</Code>
          </Fact>
        )}
      </FactGrid>
      {trigger.lastError && (
        <Stack gap={6}>
          <span className="text-13 font-medium text-meta">
            {t("detail.last_error")}
          </span>
          <Pre>{trigger.lastError}</Pre>
        </Stack>
      )}
    </Stack>
  );
}

function scheduleLabel(
  trigger: TriggerDto,
  t: Translate,
  tFlows: Translate,
  formatAt: (iso: string) => string,
): string {
  const text = scheduleOf(trigger, formatAt);
  if (text?.key === "schedule.cron") {
    const readable = shortCron(text.values.cron, tFlows);
    if (readable) return `${readable} (${text.values.timezone})`;
  }
  return text ? t(text.key, text.values) : "—";
}

function TriggerRow({
  trigger,
  open,
  busy,
  onToggle,
  onToggleState,
  onEnd,
}: {
  trigger: TriggerDto;
  open: boolean;
  busy: boolean;
  onToggle: () => void;
  onToggleState: () => void;
  onEnd: () => Promise<unknown>;
}) {
  const t = useTranslations("triggers");
  const tFlows = useTranslations("routines");
  const format = useFormatter();
  const usd = useMoney();
  const paused = trigger.state === "paused";
  return (
    <Tr
      selected={open}
      muted={paused}
      detail={open ? <TriggerDetail trigger={trigger} /> : undefined}
      {...rowProps(onToggle)}
    >
      <Td strong>
        {trigger.agent}
        <br />
        <span className="text-13 leading-[1.45] text-meta">
          {t(`origin.${trigger.origin}`)}
        </span>
      </Td>
      <Td>{trigger.purpose}</Td>
      <Td>
        {scheduleLabel(trigger, t, tFlows, (iso) => shortDateTime(iso, format))}
        <br />
        <span className="text-13 leading-[1.45] text-meta">
          {t("table.until_at", { at: shortDateTime(trigger.until, format) })}
        </span>
      </Td>
      <Td>
        {t("table.cost_of", {
          spent: usd(trigger.spentUsd),
          budget: usd(trigger.budgetUsd),
        })}
      </Td>
      <Td>
        {paused ? (
          <Status tone="warn">
            {t("state.paused", {
              reason: t(pauseReasonKey(trigger.pausedBecause)),
            })}
          </Status>
        ) : (
          <Status tone="ok">{t("state.active")}</Status>
        )}
      </Td>
      <Td onClick={(event) => event.stopPropagation()}>
        <Row gap={8}>
          <Button size={32} disabled={busy} onClick={onToggleState}>
            {paused ? t("button.resume") : t("button.pause")}
          </Button>
          <ConfirmAction
            level={1}
            tone="down"
            title={t("end.title", { agent: trigger.agent })}
            confirmLabel={t("button.end")}
            onConfirm={onEnd}
            trigger={({ start }) => (
              <Button
                size={32}
                variant="danger"
                disabled={busy}
                onClick={start}
              >
                {t("button.end")}
              </Button>
            )}
          >
            <span className="text-14 leading-[1.5] text-text">
              {t("end.text", { purpose: trigger.purpose })}
            </span>
          </ConfirmAction>
        </Row>
      </Td>
    </Tr>
  );
}

function JobsPane({ data }: { data: TriggerOverviewDto }) {
  const t = useTranslations("triggers");
  const format = useFormatter();
  const when = (iso: string | null) =>
    iso ? shortDateTime(iso, format) : t("never");
  const empty = data.jobs.length === 0 && data.batchJobs.length === 0;
  return (
    <Pane title={t("jobs.title")} description={t("jobs.description")} pad={16}>
      <Stack gap={10}>
        {empty && <Hint>{t("jobs.empty")}</Hint>}
        {data.batchJobs.map((job) => (
          <span key={job.id} className="text-14 text-text">
            {t("jobs.batch", {
              purpose: job.purpose,
              minutes: job.intervalMinutes,
            })}
          </span>
        ))}
        {data.jobs.map((job) => (
          <Row key={`${job.agentId}/${job.name}`} gap={12}>
            <span className="text-14 text-text">
              <Code color="text">{job.agentId}</Code> {job.name}
            </span>
            {job.consecutiveFailures > 0 ? (
              <Status tone="down">
                {t("jobs.failing", {
                  failures: job.consecutiveFailures,
                  next: when(job.nextProbeAt),
                })}
              </Status>
            ) : (
              <Status tone={job.lastRunAt ? "ok" : "rest"}>
                {t("jobs.ok", { at: when(job.lastRunAt) })}
              </Status>
            )}
          </Row>
        ))}
      </Stack>
    </Pane>
  );
}

export function TriggersScreen() {
  const t = useTranslations("triggers");
  const overview = useResource(() => getTriggerOverview());
  const [openId, setOpenId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<unknown>(undefined);
  const data = overview.data;

  /** The server state is the truth: every action re-reads the list. */
  const run = async (id: string, action: (id: string) => Promise<void>) => {
    setBusyId(id);
    setActionError(undefined);
    await action(id)
      .catch((cause: unknown) => setActionError(cause))
      .finally(() => overview.reload());
    setBusyId(null);
  };

  const paused = data?.triggers.filter((x) => x.state === "paused").length ?? 0;

  return (
    <Page>
      <PageHeader
        title={t("page.title")}
        breadcrumbs={[
          { label: t("page.section") },
          { label: t("page.title"), href: TRIGGERS_PATH },
        ]}
        description={t("page.description")}
        {...(data
          ? {
              situation: {
                context: t("situation.count", { count: data.triggers.length }),
                ...(paused > 0
                  ? { attention: t("situation.paused", { count: paused }) }
                  : {}),
              },
            }
          : {})}
      />
      {overview.error != null && !data ? (
        <ErrorBlock
          title={t("error.list")}
          error={overview.error}
          onRetry={() => void overview.reload()}
        />
      ) : (
        <>
          {data ? <SpendPane data={data} /> : <Skeleton height={160} />}
          {actionError != null && (
            <ErrorBlock error={actionError} what={t("error.action")} />
          )}
          {data?.triggers.length === 0 ? (
            <EmptyState message={t("empty.none")} />
          ) : (
            <Pane flush title={t("table.title")}>
              <TableScroll>
                <Table rowHeight={52} className="min-w-1000">
                  <thead>
                    <tr>
                      <Th className="w-150">{t("table.agent")}</Th>
                      <Th>{t("table.purpose")}</Th>
                      <Th className="w-180">{t("table.when")}</Th>
                      <Th className="w-130">{t("table.cost")}</Th>
                      <Th className="w-150">{t("table.state")}</Th>
                      <Th className="w-200" />
                    </tr>
                  </thead>
                  <tbody>
                    {!data && <TableSkeletonRows rows={3} columns={6} />}
                    {data?.triggers.map((trigger) => (
                      <TriggerRow
                        key={trigger.id}
                        trigger={trigger}
                        open={trigger.id === openId}
                        busy={busyId === trigger.id}
                        onToggle={() =>
                          setOpenId((current) =>
                            current === trigger.id ? null : trigger.id,
                          )
                        }
                        onToggleState={() =>
                          void run(
                            trigger.id,
                            trigger.state === "paused"
                              ? resumeTrigger
                              : pauseTrigger,
                          )
                        }
                        onEnd={() =>
                          endTrigger(trigger.id).then(() => overview.reload())
                        }
                      />
                    ))}
                  </tbody>
                </Table>
              </TableScroll>
            </Pane>
          )}
          {data && <JobsPane data={data} />}
        </>
      )}
    </Page>
  );
}
