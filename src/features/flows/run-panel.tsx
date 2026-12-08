"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import {
  BusyNotice,
  Button,
  ConfirmAction,
  ErrorBlock,
  Hint,
  Pane,
  Skeleton,
  Stack,
  Table,
  TableScroll,
  Td,
  TextLink,
  Th,
} from "@/components/ui";
import {
  cancelConductorRun,
  type ConductorRun,
  type ConductorRunResult,
  getConductorRun,
  listConductorRuns,
} from "@/lib/core/api";
import {
  type ConductorRunStartErrorKey,
  describeConductorRunStartError,
} from "@/lib/core/conductor-run-start-error";
import { useResource } from "@/lib/use-resource";

const START_ERROR_KEY: Record<ConductorRunStartErrorKey, string> = {
  runDisabledError: "error_disabled",
  runNotPublishedError: "error_not_published",
  runNotFoundError: "error_not_found",
  runError: "error_start",
};

import { apiCode } from "./api";
import type { RunGraphInfo } from "./run-results";
import { isActiveRun, RunStatus, shortRunId } from "./run-status";
import { RunTrace } from "./run-trace";
import { useWhen } from "./when";

const STOP_POLL_MS = 2000;

function CancelRun({
  slug,
  run,
  onDone,
}: {
  slug: string;
  run: ConductorRun;
  onDone: () => void;
}) {
  const t = useTranslations("workflows");
  return (
    <ConfirmAction
      level={1}
      tone="down"
      title={t("history.cancel_title")}
      confirmLabel={t("history.cancel")}
      cancelLabel={t("history.cancel_keep")}
      onConfirm={async () => {
        await cancelConductorRun(slug, run.id)
          .then(onDone)
          .catch((error: unknown) => {
            if (apiCode(error) === "conductor.run_already_ended") {
              onDone();
              return;
            }
            throw error;
          });
      }}
      trigger={({ start, busy }) => (
        <Button size={32} variant="danger" loading={busy} onClick={start}>
          {t("history.cancel")}
        </Button>
      )}
    >
      {t("history.cancel_body")}
    </ConfirmAction>
  );
}

/** Runs of the active version, newest first. A run opens its trace. */
export function RunHistory({ slug, name }: { slug: string; name: string }) {
  const t = useTranslations("workflows");
  const when = useWhen();
  const runs = useResource(() => listConductorRuns(slug), [slug]);
  const [openRun, setOpenRun] = useState<string | null>(null);
  const trace = useResource(
    () =>
      openRun
        ? getConductorRun(slug, openRun)
        : Promise.resolve<ConductorRunResult | null>(null),
    [slug, openRun],
  );

  const refresh = () => {
    void runs.reload();
    void trace.reload();
  };

  // Nothing else shows when a requested stop has landed.
  const stopping =
    trace.data?.run.cancelRequestedAt != null &&
    isActiveRun(trace.data.run.status);
  useEffect(() => {
    if (!stopping) return undefined;
    const timer = window.setInterval(refresh, STOP_POLL_MS);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopping]);

  const title = openRun
    ? t("history.run_title", { name, run: shortRunId(openRun) })
    : t("history.title", { name });

  return (
    <Pane title={title} pad={16} gap={12} description={t("history.subtitle")}>
      {openRun ? (
        <Stack>
          <TextLink onClick={() => setOpenRun(null)}>
            {t("history.back")}
          </TextLink>
          {trace.error !== undefined && (
            <ErrorBlock
              error={trace.error}
              onRetry={() => void trace.reload()}
            />
          )}
          {trace.data ? (
            <RunTrace
              result={trace.data}
              slug={slug}
              onChanged={refresh}
              action={
                isActiveRun(trace.data.run.status) ? (
                  <CancelRun
                    slug={slug}
                    run={trace.data.run}
                    onDone={refresh}
                  />
                ) : undefined
              }
            />
          ) : (
            trace.error === undefined && <Skeleton height={120} />
          )}
        </Stack>
      ) : runs.error !== undefined ? (
        <ErrorBlock
          error={runs.error}
          what={t("history.error")}
          onRetry={() => void runs.reload()}
        />
      ) : runs.data === undefined ? (
        <Skeleton height={120} />
      ) : runs.data.runs.length === 0 ? (
        <Hint>{t("history.empty")}</Hint>
      ) : (
        <TableScroll>
          <Table rowHeight={44}>
            <thead>
              <tr>
                <Th>{t("history.col_status")}</Th>
                <Th>{t("history.col_trigger")}</Th>
                <Th>{t("history.col_start")}</Th>
                <Th className="w-200" />
              </tr>
            </thead>
            <tbody>
              {runs.data.runs.map((run) => (
                <tr key={run.id}>
                  <Td strong>
                    <RunStatus status={run.status} />
                  </Td>
                  <Td>
                    <code className="font-mono text-13 text-text">
                      {run.triggerKind}
                    </code>
                  </Td>
                  <Td>{when(run.startedAt)}</Td>
                  <Td>
                    <span className="flex items-center gap-8">
                      <TextLink
                        icon="arrow-right"
                        onClick={() => setOpenRun(run.id)}
                      >
                        {t("history.open")}
                      </TextLink>
                      {isActiveRun(run.status) && (
                        <CancelRun slug={slug} run={run} onDone={refresh} />
                      )}
                    </span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableScroll>
      )}
    </Pane>
  );
}

/** The run just started from the list or the designer. */
export function LiveRun({
  title,
  result,
  running,
  error,
  onChanged,
  onClose,
  slug,
  graphInfo,
}: {
  title: string;
  /** ADR 0417 — the workflow, so the trace can show items and messages. */
  slug?: string | null;
  graphInfo?: RunGraphInfo;
  result: ConductorRunResult | null;
  running: boolean;
  error: unknown;
  onChanged?: () => void;
  onClose?: () => void;
}) {
  const t = useTranslations("workflows");
  return (
    <Pane
      title={title}
      pad={16}
      gap={12}
      actions={
        onClose && !running ? (
          <Button size={32} variant="ghost" onClick={onClose}>
            {t("button.close")}
          </Button>
        ) : undefined
      }
    >
      <Stack>
        {running && <BusyNotice label={t("run.polling")} />}
        {error !== undefined && (
          <ErrorBlock
            error={error}
            what={t(
              `run.${START_ERROR_KEY[describeConductorRunStartError(error).key]}`,
            )}
          />
        )}
        {result && (
          <RunTrace
            result={result}
            onChanged={onChanged}
            slug={slug ?? undefined}
            graphInfo={graphInfo}
          />
        )}
      </Stack>
    </Pane>
  );
}
