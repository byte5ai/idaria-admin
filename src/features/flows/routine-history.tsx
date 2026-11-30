"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ErrorBlock,
  Hint,
  LoadMore,
  Pane,
  Status,
  type StatusTone,
  Table,
  TableScroll,
  TableSkeletonRows,
  Td,
  TextLink,
  Th,
} from "@/components/ui";
import {
  listRoutineRuns,
  type RoutineRunStatus,
  type RoutineRunSummaryDto,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { COST_FORMAT, hasOlderRuns, HISTORY_PAGE } from "./routine-format";

const RUN_TONE: Record<RoutineRunStatus, StatusTone> = {
  ok: "ok",
  error: "down",
  timeout: "down",
  cancelled: "rest",
  silent: "neutral",
};

function formatSeconds(ms: number | null): string {
  return ms === null ? "–" : `${Math.round(ms / 1000)} s`;
}

function startText(
  iso: string,
  format: ReturnType<typeof useFormatter>,
): string {
  return format.dateTime(new Date(iso), {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function RunRow({
  run,
  routineId,
}: {
  run: RoutineRunSummaryDto;
  routineId: string;
}) {
  const t = useTranslations("routines");
  const format = useFormatter();
  return (
    <tr>
      <Td strong>
        <code className="font-mono text-13 whitespace-nowrap text-ink">
          {startText(run.startedAt, format)}
        </code>
      </Td>
      <Td>{t(`trigger.${run.trigger}`)}</Td>
      <Td>
        <Status tone={RUN_TONE[run.status]}>
          {t(`run_status.${run.status}`)}
        </Status>
      </Td>
      <Td>
        <code className="font-mono text-13 whitespace-nowrap text-text">
          {formatSeconds(run.durationMs)}
        </code>
      </Td>
      <Td>
        <span className="whitespace-nowrap">
          {run.toolCalls ?? "–"}
          {run.iterations !== null && (
            <Hint>
              {" · "}
              {t("history.iterations", { count: run.iterations })}
            </Hint>
          )}
        </span>
      </Td>
      <Td>
        <code className="font-mono text-13 whitespace-nowrap text-text tabular-nums">
          {typeof run.costUsd === "number"
            ? format.number(run.costUsd, COST_FORMAT)
            : "–"}
        </code>
      </Td>
      <Td>
        {run.errorMessage ? (
          <span
            className="line-clamp-2 font-mono text-12 break-words text-status-danger"
            title={run.errorMessage}
          >
            {run.errorMessage}
          </span>
        ) : (
          "–"
        )}
      </Td>
      <Td>
        <TextLink
          icon="arrow-right"
          href={`/flows/routines/${routineId}/runs/${run.id}`}
        >
          {t("history.trace")}
        </TextLink>
      </Td>
    </tr>
  );
}

/**
 * The newest page comes from the server and is re-read when a run ends
 * (`lastRunAt`); older pages are appended with `before=` the oldest start.
 */
export function RoutineHistory({
  routineId,
  lastRunAt,
}: {
  routineId: string;
  lastRunAt: string | null;
}) {
  const t = useTranslations("routines");
  const format = useFormatter();
  const [older, setOlder] = useState<RoutineRunSummaryDto[]>([]);
  const [olderLast, setOlderLast] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailure, setMoreFailure] = useState<unknown>(undefined);
  const first = useResource(
    () =>
      listRoutineRuns(routineId, { limit: HISTORY_PAGE }).then((result) => {
        setOlder([]);
        setOlderLast(null);
        return result;
      }),
    [routineId, lastRunAt],
  );
  const newest = first.data?.runs ?? [];
  const runs = [...newest, ...older];
  const oldest = runs.at(-1)?.startedAt;
  const more = oldest !== undefined && hasOlderRuns(olderLast ?? newest.length);

  const loadMore = async () => {
    if (!oldest) return;
    setLoadingMore(true);
    setMoreFailure(undefined);
    await listRoutineRuns(routineId, { limit: HISTORY_PAGE, before: oldest })
      .then((page) => {
        setOlder((current) => [...current, ...page.runs]);
        setOlderLast(page.runs.length);
        return page;
      })
      .catch((error: unknown) => setMoreFailure(error));
    setLoadingMore(false);
  };

  return (
    <Pane
      flush
      title={t("history.title")}
      description={t("history.loaded", { count: runs.length })}
      actions={
        <Button
          size={32}
          variant="ghost"
          icon="refresh"
          onClick={() => void first.reload()}
        >
          {t("button.refresh")}
        </Button>
      }
    >
      {first.error !== undefined ? (
        <div className="p-16">
          <ErrorBlock
            what={t("history.error")}
            error={first.error}
            onRetry={() => void first.reload()}
          />
        </div>
      ) : first.data?.runs.length === 0 ? (
        <div className="p-16">
          <Hint>{t("history.empty")}</Hint>
        </div>
      ) : (
        <>
          <TableScroll>
            <Table rowHeight={44}>
              <thead>
                <tr>
                  <Th>{t("history.col_start")}</Th>
                  <Th>{t("history.col_trigger")}</Th>
                  <Th>{t("history.col_status")}</Th>
                  <Th>{t("history.col_duration")}</Th>
                  <Th>{t("history.col_tools")}</Th>
                  <Th>{t("history.col_cost")}</Th>
                  <Th>{t("history.col_error")}</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {first.data === undefined ? (
                  <TableSkeletonRows rows={3} columns={8} />
                ) : (
                  runs.map((run) => (
                    <RunRow key={run.id} run={run} routineId={routineId} />
                  ))
                )}
              </tbody>
            </Table>
          </TableScroll>
          <div className="flex flex-col gap-10 p-16">
            {typeof first.data?.totalCostUsd === "number" && (
              <Hint>
                {t("history.total_cost", {
                  cost: format.number(first.data.totalCostUsd, COST_FORMAT),
                })}
              </Hint>
            )}
            {moreFailure !== undefined && (
              <ErrorBlock what={t("history.error")} error={moreFailure} />
            )}
            {more && (
              <LoadMore loading={loadingMore} onClick={() => void loadMore()} />
            )}
          </div>
        </>
      )}
    </Pane>
  );
}
