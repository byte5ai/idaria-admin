"use client";

import { useFormatter, useTranslations } from "next-intl";

import {
  Code,
  ErrorBlock,
  Fact,
  FactGrid,
  Hint,
  Page,
  PageHeader,
  Pane,
  Prose,
  Skeleton,
  Stack,
  Status,
} from "@/components/ui";
import {
  getRoutineRun,
  listRoutines,
  type RoutineRunDetailDto,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { apiCode } from "./api";
import { formatSeconds } from "./routines-screen";
import { TraceTree } from "./trace-tree";

const hasTrace = (trace: unknown) =>
  trace !== null &&
  trace !== undefined &&
  (typeof trace !== "object" || Object.keys(trace).length > 0);

function RunDetail({ run }: { run: RoutineRunDetailDto }) {
  const t = useTranslations("routines");
  const format = useFormatter();
  const time = (iso: string | null) =>
    iso
      ? format.dateTime(new Date(iso), {
          dateStyle: "medium",
          timeStyle: "medium",
        })
      : "–";
  return (
    <>
      <Pane>
        <FactGrid columns={4}>
          <Fact label={t("run.trigger")}>{t(`trigger.${run.trigger}`)}</Fact>
          <Fact label={t("run.status")}>
            <Status tone={run.status === "ok" ? "ok" : "down"}>
              {t(`run_status.${run.status}`)}
            </Status>
          </Fact>
          <Fact label={t("run.duration")}>{formatSeconds(run.durationMs)}</Fact>
          <Fact label={t("run.iterations_tools")}>
            {run.iterations ?? "–"} · {run.toolCalls ?? "–"}
          </Fact>
          <Fact label={t("run.started")}>{time(run.startedAt)}</Fact>
          <Fact label={t("run.finished")}>{time(run.finishedAt)}</Fact>
          <Fact label={t("run.run_id")}>
            <Code size={12} color="text">
              {run.id}
            </Code>
          </Fact>
          <Fact label={t("run.routine_id")}>
            <Code size={12} color="text">
              {run.routineId}
            </Code>
          </Fact>
        </FactGrid>
      </Pane>
      {run.errorMessage && (
        <Pane title={t("run.error")} tone="down">
          <div className="rounded-editor border border-line bg-web-card px-12 py-10 font-mono text-12 wrap-anywhere whitespace-pre-wrap text-status-danger">
            {run.errorMessage}
          </div>
        </Pane>
      )}
      <Pane title={t("run.prompt")}>
        <Prose className="whitespace-pre-wrap">{run.prompt}</Prose>
      </Pane>
      <Pane title={t("run.answer")}>
        {run.answer ? (
          <Prose className="whitespace-pre-wrap">{run.answer}</Prose>
        ) : (
          <Hint>{t("run.no_answer")}</Hint>
        )}
      </Pane>
      <Pane flush title={t("run.trace")} description={t("run.trace_hint")}>
        {hasTrace(run.runTrace) ? (
          <TraceTree trace={run.runTrace} />
        ) : (
          <div className="p-16">
            <Hint>{t("run.trace_empty")}</Hint>
          </div>
        )}
      </Pane>
    </>
  );
}

export function RoutineRunScreen({ id, runId }: { id: string; runId: string }) {
  const t = useTranslations("routines");
  const run = useResource(() => getRoutineRun(id, runId), [id, runId]);
  const routines = useResource(() => listRoutines(), []);
  const name = routines.data?.routines.find((item) => item.id === id)?.name;
  const notFound =
    apiCode(run.error) === "routines.run_not_found" ||
    apiCode(run.error) === "routines.not_found";

  return (
    <Page>
      <PageHeader
        title={t("run.title")}
        breadcrumbs={[
          { label: t("breadcrumb.flows") },
          { label: t("title"), href: "/flows/routines" },
          ...(name ? [{ label: name, href: "/flows/routines" }] : []),
          { label: t("run.title") },
        ]}
        description={name}
      />
      {run.error !== undefined ? (
        <ErrorBlock
          title={t(notFound ? "run.not_found" : "run.load_error")}
          error={run.error}
          onRetry={notFound ? undefined : () => void run.reload()}
          action={{ label: t("run.back"), href: "/flows/routines" }}
        />
      ) : run.data === undefined ? (
        <Stack gap={20}>
          <Skeleton height={120} />
          <Skeleton height={200} />
        </Stack>
      ) : (
        <RunDetail run={run.data.run} />
      )}
    </Page>
  );
}
