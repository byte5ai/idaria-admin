"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";

import {
  Button,
  Code,
  ConfirmAction,
  EmptyState,
  ErrorBlock,
  Fact,
  FactGrid,
  Hint,
  KeyValueRow,
  Metric,
  Pane,
  ProgressBeam,
  Prose,
  Row,
  Skeleton,
  Stack,
  Status,
  type StatusTone,
  Table,
  TableScroll,
  Td,
  Th,
} from "@/components/ui";
import { useResource } from "@/lib/use-resource";

import {
  getLifecycleLastRuns,
  getLifecycleStats,
  type LifecycleLastRuns,
  type LifecycleRun,
  type LifecycleStats,
  runLifecycle,
} from "../knowledge-api";
import { KnowledgePage, useKnowledgeCrumbs } from "../shared/page-shell";
import { SourceFailure } from "../shared/source-failure";
import { useKnowledgeFormat } from "../shared/use-knowledge-format";

const WARN_RATIO = 0.8;

function health(ratio: number): { tone: StatusTone; key: string } {
  if (ratio > 1) return { tone: "down", key: "over" };
  if (ratio > WARN_RATIO) return { tone: "warn", key: "near" };
  return { tone: "ok", key: "ok" };
}

export function LifecycleScreen() {
  const t = useTranslations("lifecycle");
  const crumbs = useKnowledgeCrumbs();
  const format = useKnowledgeFormat();
  const stats = useResource(() => getLifecycleStats(), []);
  const runs = useResource(() => getLifecycleLastRuns(), []);
  const [busy, setBusy] = useState<LifecycleRun | null>(null);
  const [error, setError] = useState<unknown>(undefined);

  const reload = () => {
    void stats.reload();
    void runs.reload();
  };

  const run = async (kind: LifecycleRun) => {
    setBusy(kind);
    setError(undefined);
    await runLifecycle(kind)
      .then((res) => res)
      .catch((cause: unknown) => setError(cause));
    setBusy(null);
    reload();
  };

  const sourceError = stats.error ?? runs.error;

  return (
    <KnowledgePage
      breadcrumbs={[crumbs.root, { label: t("title.page") }]}
      title={t("title.page")}
      description={t("description.page")}
      actions={
        <Button
          size={32}
          icon="refresh"
          loading={stats.loading}
          disabled={busy !== null}
          onClick={reload}
        >
          {t("button.reload")}
        </Button>
      }
    >
      {stats.error !== undefined && !stats.data ? (
        <SourceFailure
          error={stats.error}
          title={t("title.page")}
          unavailable={t("error.unavailable")}
          onRetry={reload}
        />
      ) : !stats.data ? (
        <Pane title={t("title.tier")}>
          <Stack>
            <Skeleton height={24} width="30%" />
            <Skeleton height={14} width="50%" />
          </Stack>
        </Pane>
      ) : (
        <>
          <Actions busy={busy} onRun={(kind) => run(kind)} />
          {error !== undefined && (
            <ErrorBlock error={error} title={t("error.run_failed")} />
          )}
          <Distribution stats={stats.data} />
          <TopScopes stats={stats.data} />
          {runs.data ? (
            <LastRuns runs={runs.data} />
          ) : sourceError !== undefined ? (
            <SourceFailure
              error={sourceError}
              title={t("title.last_runs")}
              onRetry={() => void runs.reload()}
            />
          ) : null}
          <Hint>
            {t("hint.raw_names", {
              total: format.count(stats.data.totalTurns),
            })}
          </Hint>
        </>
      )}
    </KnowledgePage>
  );
}

function Actions({
  busy,
  onRun,
}: {
  busy: LifecycleRun | null;
  onRun: (kind: LifecycleRun) => Promise<void>;
}) {
  const t = useTranslations("lifecycle");
  const locked = busy !== null;
  return (
    <Pane title={t("title.actions")} description={t("action.description")}>
      <Stack>
        <Row>
          <ConfirmAction
            level={1}
            tone="warn"
            title={t("action.decay_confirm_title")}
            confirmLabel={t("action.decay")}
            onConfirm={() => onRun("run-decay")}
            trigger={({ start }) => (
              <Button
                variant="danger"
                size={32}
                loading={busy === "run-decay"}
                disabled={locked}
                onClick={start}
              >
                {t("action.decay")}
              </Button>
            )}
          >
            <Prose>{t("action.decay_confirm_body")}</Prose>
          </ConfirmAction>
          <ConfirmAction
            level={1}
            tone="warn"
            title={t("action.gc_confirm_title")}
            confirmLabel={t("action.gc")}
            onConfirm={() => onRun("run-gc")}
            trigger={({ start }) => (
              <Button
                variant="danger"
                size={32}
                loading={busy === "run-gc"}
                disabled={locked}
                onClick={start}
              >
                {t("action.gc")}
              </Button>
            )}
          >
            <Prose>{t("action.gc_confirm_body")}</Prose>
          </ConfirmAction>
          <Button
            size={32}
            loading={busy === "run-access-flush"}
            disabled={locked}
            onClick={() => void onRun("run-access-flush")}
          >
            {t("action.flush")}
          </Button>
        </Row>
        <Hint>{t("action.flush_hint")}</Hint>
        {locked && <ProgressBeam label={t("action.running")} />}
      </Stack>
    </Pane>
  );
}

function Distribution({ stats }: { stats: LifecycleStats }) {
  const t = useTranslations("lifecycle");
  const format = useKnowledgeFormat();
  const big = (value: number) => (
    <Metric size={24}>{format.count(value)}</Metric>
  );
  return (
    <>
      <Pane pad={16} title={t("title.tier")}>
        <FactGrid columns={4}>
          <Fact
            label={
              <Code size={12} color="meta">
                HOT
              </Code>
            }
          >
            {big(stats.byTier.HOT)}
          </Fact>
          <Fact
            label={
              <Code size={12} color="meta">
                WARM
              </Code>
            }
          >
            {big(stats.byTier.WARM)}
          </Fact>
          <Fact
            label={
              <Code size={12} color="meta">
                COLD
              </Code>
            }
          >
            {big(stats.byTier.COLD)}
          </Fact>
          <Fact label={t("distribution.total")}>{big(stats.totalTurns)}</Fact>
        </FactGrid>
      </Pane>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-20">
        <Pane pad={16} title={t("title.entry_type")}>
          <FactGrid columns={3}>
            <Fact
              label={
                <Code size={12} color="meta">
                  memory
                </Code>
              }
            >
              {big(stats.byEntryType.memory)}
            </Fact>
            <Fact
              label={
                <Code size={12} color="meta">
                  process
                </Code>
              }
            >
              {big(stats.byEntryType.process)}
            </Fact>
            <Fact
              label={
                <Code size={12} color="meta">
                  task
                </Code>
              }
            >
              {big(stats.byEntryType.task)}
            </Fact>
          </FactGrid>
        </Pane>
        <Pane pad={16} title={t("title.decay")}>
          <FactGrid columns={4}>
            <Fact label={t("distribution.decay_high")}>
              {big(stats.decayDistribution.high)}
            </Fact>
            <Fact label={t("distribution.decay_upper")}>
              {big(stats.decayDistribution.upperMid)}
            </Fact>
            <Fact label={t("distribution.decay_lower")}>
              {big(stats.decayDistribution.lowerMid)}
            </Fact>
            <Fact label={t("distribution.decay_cold")}>
              {big(stats.decayDistribution.cold)}
            </Fact>
          </FactGrid>
        </Pane>
      </div>
    </>
  );
}

function TopScopes({ stats }: { stats: LifecycleStats }) {
  const t = useTranslations("lifecycle");
  const format = useKnowledgeFormat();
  const rows = stats.topScopesByCount.slice(0, 10);
  if (rows.length === 0) {
    return <EmptyState title={t("title.scopes")} message={t("scope.empty")} />;
  }
  const hotMax = stats.quotas?.hotMaxEntries;
  const charMax = stats.quotas?.maxTotalChars;
  const ratio = (value: number, max: number | undefined) =>
    max === undefined || max === 0 ? 0 : value / max;

  return (
    <Pane flush title={t("title.scopes")}>
      <TableScroll>
        <Table className="min-w-860">
          <thead>
            <tr>
              <Th>{t("scope.scope")}</Th>
              <Th className="w-160" align="right">
                {t("scope.turns")}
              </Th>
              <Th className="w-200" align="right">
                {t("scope.chars")}
              </Th>
              <Th className="w-240">{t("scope.health")}</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const worst = Math.max(
                ratio(row.count, hotMax),
                ratio(row.chars, charMax),
              );
              const state = health(worst);
              return (
                <tr key={row.scope}>
                  <Td strong>
                    <Code>{row.scope}</Code>
                  </Td>
                  <Td align="right">
                    {format.count(row.count)}
                    {hotMax !== undefined && ` / ${format.count(hotMax)}`}
                  </Td>
                  <Td align="right">
                    {format.count(row.chars)}
                    {charMax !== undefined && ` / ${format.count(charMax)}`}
                  </Td>
                  <Td>
                    {stats.quotas ? (
                      <Status tone={state.tone}>
                        {t(`scope.health_${state.key}`)}
                      </Status>
                    ) : (
                      <Hint>{t("scope.no_quota")}</Hint>
                    )}
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </TableScroll>
    </Pane>
  );
}

function RunPane({
  title,
  at,
  children,
}: {
  title: ReactNode;
  at: string | undefined;
  children: ReactNode;
}) {
  const t = useTranslations("lifecycle");
  const format = useKnowledgeFormat();
  return (
    <Pane
      pad={16}
      gap={8}
      title={title}
      description={at ? format.dateTime(at) : undefined}
    >
      {at ? children : <Hint>{t("run.never")}</Hint>}
    </Pane>
  );
}

function LastRuns({ runs }: { runs: LifecycleLastRuns }) {
  const t = useTranslations("lifecycle");
  const format = useKnowledgeFormat();
  const row = (label: string, value: number) => (
    <KeyValueRow label={label}>{format.count(value)}</KeyValueRow>
  );
  const duration = (ms: number) => (
    <KeyValueRow label={t("run.duration")}>{format.seconds(ms)}</KeyValueRow>
  );
  return (
    <div className="grid grid-cols-[repeat(3,minmax(0,1fr))] items-start gap-20">
      <RunPane title={t("run.decay")} at={runs.decay?.at}>
        {runs.decay && (
          <div>
            {row(t("run.updated"), runs.decay.stats.decayUpdated)}
            {row("HOT → WARM", runs.decay.stats.hotToWarm)}
            {row("WARM → COLD", runs.decay.stats.warmToCold)}
            {row(t("run.done_tasks"), runs.decay.stats.doneTasksDeleted)}
            {duration(runs.decay.stats.durationMs)}
          </div>
        )}
      </RunPane>
      <RunPane title={t("run.gc")} at={runs.gc?.at}>
        {runs.gc && (
          <div>
            {row(t("run.scopes"), runs.gc.stats.scopesAffected)}
            {row(t("run.by_count"), runs.gc.stats.evictedByCount)}
            {row(t("run.by_chars"), runs.gc.stats.evictedByChars)}
            {duration(runs.gc.stats.durationMs)}
          </div>
        )}
      </RunPane>
      <RunPane title={t("run.flush")} at={runs.accessFlush?.at}>
        {runs.accessFlush && (
          <div>
            {row(t("run.flushed"), runs.accessFlush.stats.flushed)}
            {row("COLD → WARM", runs.accessFlush.stats.promotedColdToWarm)}
            {duration(runs.accessFlush.stats.durationMs)}
          </div>
        )}
      </RunPane>
    </div>
  );
}
