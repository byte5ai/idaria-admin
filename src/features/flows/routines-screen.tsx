"use client";

import { useFormatter, useTranslations } from "next-intl";
import { type ReactNode, useCallback, useEffect, useState } from "react";

import {
  Button,
  ConfirmAction,
  DegradedSection,
  EmptyState,
  ErrorBlock,
  Hint,
  Menu,
  Page,
  PageHeader,
  Pane,
  Skeleton,
  Stack,
  Status,
  type StatusTone,
  Table,
  TableScroll,
  TableSkeletonRows,
  Td,
  TextLink,
  Th,
  Tr,
  UndoToast,
} from "@/components/ui";
import {
  deleteRoutine,
  listRoutineRuns,
  listRoutines,
  type RoutineDto,
  type RoutineRunStatus,
  setRoutineStatus,
  triggerRoutineNow,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { apiCode } from "./api";
import { shortCron } from "./cron";
import { formatInZone } from "./routine-format";
import { RoutineHistory } from "./routine-history";
import { RoutineTemplateEditor } from "./routine-template-editor";
import { useDay, useWhen } from "./when";

/** How often the list is re-read while a routine run is in flight. */
const RUNNING_POLL_MS = 5_000;

const RUN_TONE: Record<RoutineRunStatus, StatusTone> = {
  ok: "ok",
  error: "down",
  timeout: "down",
  cancelled: "rest",
  silent: "neutral",
};

/** The runner writes this when a web chat is gone and it paused the routine. */
const isAutoPaused = (routine: RoutineDto) =>
  routine.status === "paused" &&
  (routine.lastRunError ?? "").includes("the routine was paused");

const ranBadly = (routine: RoutineDto) =>
  routine.status === "active" &&
  routine.lastRunAt !== null &&
  (routine.lastRunStatus === "error" || routine.lastRunStatus === "timeout");

const newestRun = (a: RoutineDto, b: RoutineDto) =>
  (b.lastRunAt ?? "").localeCompare(a.lastRunAt ?? "");

export function formatSeconds(ms: number | null): string {
  if (ms === null) return "–";
  return `${Math.round(ms / 1000)} s`;
}

function dayText(iso: string, format: ReturnType<typeof useFormatter>) {
  return format.dateTime(new Date(iso), { day: "2-digit", month: "2-digit" });
}

function startText(iso: string, format: ReturnType<typeof useFormatter>) {
  const time = format.dateTime(new Date(iso), {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${dayText(iso, format)} ${time}`;
}

/** The list carries no duration, so the newest run supplies it. */
function LastRunTime({ routine }: { routine: RoutineDto }) {
  const when = useWhen("routines");
  const lastRunAt = routine.lastRunAt;
  const runs = useResource(
    () => listRoutineRuns(routine.id, { limit: 1 }),
    [routine.id, lastRunAt],
  );
  const durationMs = runs.data?.runs[0]?.durationMs ?? null;
  return (
    <Hint>
      {when(lastRunAt)}
      {durationMs !== null && ` · ${formatSeconds(durationMs)}`}
    </Hint>
  );
}

function RoutineStatus({ routine }: { routine: RoutineDto }) {
  const t = useTranslations("routines");
  if (isAutoPaused(routine)) {
    return <Status tone="warn">{t("status.auto_paused")}</Status>;
  }
  return routine.status === "active" ? (
    <Status tone="ok">{t("status.active")}</Status>
  ) : (
    <Status tone="rest">{t("status.paused")}</Status>
  );
}

function Details({
  routine,
  onSaved,
}: {
  routine: RoutineDto;
  onSaved: () => void;
}) {
  const t = useTranslations("routines");
  const format = useFormatter();
  return (
    <div className="grid items-start gap-20 min-[1000px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Stack gap={20}>
        <Pane
          pad={16}
          gap={10}
          title={routine.name}
          description={t("detail.subtitle")}
        >
          <Stack>
            <p className="m-0 text-15 leading-[1.5] whitespace-pre-wrap text-ink">
              {routine.prompt}
            </p>
            <Hint>
              {[
                t("detail.tenant", { tenant: routine.tenant }),
                t("detail.timeout", {
                  seconds: Math.round(routine.timeoutMs / 1000),
                }),
                t("detail.created", {
                  when: dayText(routine.createdAt, format),
                }),
                t("detail.updated", {
                  when: dayText(routine.updatedAt, format),
                }),
              ].join(" · ")}
            </Hint>
            {routine.agentProblem && (
              <Status tone="down">
                {t("agent.problem")}: {routine.agentProblem}
              </Status>
            )}
            {routine.lastRunError && (
              <div className="rounded-editor border border-line bg-web-card px-12 py-10 font-mono text-12 wrap-anywhere whitespace-pre-wrap text-status-danger">
                {routine.lastRunError}
              </div>
            )}
          </Stack>
        </Pane>
        <RoutineHistory
          key={routine.id}
          routineId={routine.id}
          lastRunAt={routine.lastRunAt}
        />
      </Stack>
      <RoutineTemplateEditor
        key={routine.id}
        routine={routine}
        onSaved={onSaved}
      />
    </div>
  );
}

function RoutineRow({
  routine,
  selected,
  detail,
  onSelect,
  onChanged,
  onTriggered,
  onFailure,
}: {
  routine: RoutineDto;
  selected: boolean;
  detail: ReactNode;
  onSelect: () => void;
  onChanged: () => void;
  onTriggered: () => void;
  onFailure: (error: unknown) => void;
}) {
  const t = useTranslations("routines");
  const format = useFormatter();
  const [busy, setBusy] = useState(false);
  const paused = routine.status === "paused";
  const running = routine.running === true;
  const short = shortCron(routine.cron, t);

  // While a run is in flight the list is re-read, so status, history and the
  // button follow without a reload.
  useEffect(() => {
    if (!running) return undefined;
    const timer = window.setInterval(onChanged, RUNNING_POLL_MS);
    return () => window.clearInterval(timer);
  }, [running, onChanged]);

  const act = async (action: () => Promise<unknown>) => {
    setBusy(true);
    onFailure(undefined);
    await action().catch(onFailure);
    setBusy(false);
  };

  return (
    <Tr selected={selected} detail={detail} onClick={onSelect}>
      <Td strong>
        <div className="flex flex-col gap-2">
          <span className="text-14 font-medium text-ink">{routine.name}</span>
          <code className="bg-transparent font-mono text-12 text-meta">
            {routine.id.slice(0, 8)} · {routine.userId}
          </code>
          <Hint>
            {routine.agentSlug
              ? t("agent.assigned", { slug: routine.agentSlug })
              : t("agent.none")}
          </Hint>
          {routine.agentProblem && (
            <Status tone="down">{t("agent.problem")}</Status>
          )}
        </div>
      </Td>
      <Td>
        <code className="bg-transparent font-mono text-13 text-ink">
          {routine.cron}
        </code>
        {short && (
          <>
            <br />
            <Hint>{short}</Hint>
          </>
        )}
        <br />
        <Hint>
          {routine.nextRunAt
            ? t("schedule.next", {
                time: formatInZone(routine.nextRunAt, routine.timeZone, format),
              })
            : t("schedule.no_next")}
        </Hint>
        <br />
        <Hint>{t("schedule.zone", { zone: routine.timeZone ?? "UTC" })}</Hint>
        {routine.until && (
          <>
            <br />
            <Hint>
              {t("schedule.until", {
                time: formatInZone(routine.until, routine.timeZone, format),
              })}
            </Hint>
          </>
        )}
      </Td>
      <Td>{routine.channel}</Td>
      <Td>
        <RoutineStatus routine={routine} />
      </Td>
      <Td>
        {isAutoPaused(routine) ? (
          <Hint>{t("status.chat_deleted")}</Hint>
        ) : routine.lastRunAt ? (
          <>
            {routine.lastRunStatus ? (
              <Status tone={RUN_TONE[routine.lastRunStatus]}>
                {t(`run_status.${routine.lastRunStatus}`)}
              </Status>
            ) : (
              <Status tone="rest">–</Status>
            )}
            <br />
            <LastRunTime routine={routine} />
          </>
        ) : (
          <Status tone="rest">{t("status.never")}</Status>
        )}
      </Td>
      <Td>
        <div
          className="flex min-w-0 items-center justify-start gap-6"
          onClick={(event) => event.stopPropagation()}
        >
          <Button
            size={32}
            icon="play"
            disabled={paused || busy || running}
            onClick={() =>
              void act(() => triggerRoutineNow(routine.id).then(onTriggered))
            }
          >
            {running ? t("action.running") : t("action.trigger")}
          </Button>
          <Button
            size={32}
            variant="ghost"
            icon={paused ? "play" : "pause"}
            disabled={busy}
            onClick={() =>
              void act(() =>
                setRoutineStatus(routine.id, paused ? "active" : "paused").then(
                  onChanged,
                ),
              )
            }
          >
            {paused ? t("action.resume") : t("action.pause")}
          </Button>
          <ConfirmAction
            level={1}
            tone="down"
            title={t("delete.title", { name: routine.name })}
            confirmLabel={t("delete.confirm")}
            onConfirm={async () => {
              await deleteRoutine(routine.id).then(onChanged);
            }}
            trigger={({ start }) => (
              <Menu
                label={t("delete.menu")}
                items={[
                  { label: t("delete.confirm"), danger: true, onSelect: start },
                ]}
              />
            )}
          >
            {t("delete.body")}
          </ConfirmAction>
        </div>
      </Td>
    </Tr>
  );
}

/** Recurring agent runs across all tenants. Created in chat, watched here. */
export function RoutinesScreen() {
  const t = useTranslations("routines");
  const day = useDay("routines");
  const routines = useResource(() => listRoutines(), []);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ id: number; web: boolean } | null>(
    null,
  );
  const [failure, setFailure] = useState<unknown>(undefined);

  const refresh = useCallback(() => {
    void routines.reload();
  }, [routines]);

  const list = [...(routines.data?.routines ?? [])].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  const active = list.filter((routine) => routine.status === "active").length;
  const paused = list.length - active;
  const code = apiCode(failure);

  const [failed] = list.filter(ranBadly).sort(newestRun);
  const [autoPaused] = list.filter(isAutoPaused).sort(newestRun);
  const attention = failed
    ? t(
        failed.lastRunStatus === "timeout"
          ? "situation.timeout"
          : "situation.failed",
        { name: failed.name, day: day(failed.lastRunAt ?? failed.updatedAt) },
      )
    : autoPaused && t("situation.auto_paused", { name: autoPaused.name });

  return (
    <Page>
      <PageHeader
        title={t("title")}
        breadcrumbs={[
          { label: t("breadcrumb.flows") },
          { label: t("title"), href: "/flows/routines" },
        ]}
        situation={
          routines.data && routines.error === undefined
            ? {
                context: t("situation.count", { total: list.length, active }),
                attention,
              }
            : undefined
        }
        description={t("description")}
        meta={
          routines.data && (
            <span className="text-13 text-meta">
              {t("counts", { total: list.length, active, paused })}
            </span>
          )
        }
      />
      {routines.error !== undefined && routines.data === undefined ? (
        <DegradedSection
          title={t("title")}
          reason={t("error.unreachable")}
          onRetry={() => void routines.reload()}
        />
      ) : routines.data === undefined ? (
        <Skeleton height={200} />
      ) : list.length === 0 ? (
        <EmptyState title={t("empty.title")} message={t("empty.message")} />
      ) : (
        <>
          <Pane flush>
            <TableScroll>
              <Table rowHeight={52}>
                <thead>
                  <tr>
                    <Th>{t("col.routine")}</Th>
                    <Th className="w-130">{t("col.schedule")}</Th>
                    <Th className="w-80">{t("col.channel")}</Th>
                    <Th className="w-170">{t("col.status")}</Th>
                    <Th className="w-150">{t("col.last_run")}</Th>
                    <Th className="w-250" />
                  </tr>
                </thead>
                <tbody>
                  {list.map((routine) => (
                    <RoutineRow
                      key={routine.id}
                      routine={routine}
                      selected={routine.id === selectedId}
                      detail={
                        routine.id === selectedId ? (
                          <Details routine={routine} onSaved={refresh} />
                        ) : undefined
                      }
                      onSelect={() =>
                        setSelectedId(
                          routine.id === selectedId ? null : routine.id,
                        )
                      }
                      onChanged={refresh}
                      onTriggered={() => {
                        setNotice({
                          id: Date.now(),
                          web: routine.channel === "web",
                        });
                        refresh();
                      }}
                      onFailure={setFailure}
                    />
                  ))}
                </tbody>
              </Table>
            </TableScroll>
          </Pane>
          {notice && (
            <UndoToast
              key={notice.id}
              duration={45_000}
              message={t(notice.web ? "notice.web" : "notice.channel")}
              onExpire={() => setNotice(null)}
            />
          )}
          {failure !== undefined && (
            <ErrorBlock
              error={failure}
              what={
                code === "routines.chat_unavailable"
                  ? t("error.chat_unavailable")
                  : code === "routines.not_active"
                    ? t("error.not_active")
                    : code === "routines.run_in_progress"
                      ? t("error.run_in_progress")
                      : code === "routines.agent_unavailable"
                        ? t("error.agent_unavailable")
                        : undefined
              }
              action={
                code === "routines.chat_unavailable"
                  ? { label: t("error.open_llm"), href: "/system/llm" }
                  : undefined
              }
            />
          )}
        </>
      )}
    </Page>
  );
}
