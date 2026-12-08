"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect } from "react";

import {
  Button,
  Code,
  ConfirmAction,
  Hint,
  Menu,
  type MenuItem,
  NotAvailable,
  Pane,
  Status,
  Table,
  TableScroll,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import {
  type ConductorRun,
  type ConductorWorkflow,
  deleteConductorWorkflow,
  getConductorWorkflowGraph,
  listConductorRuns,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { apiCode, setWorkflowStatus } from "./api";
import { shortCron } from "./cron";
import { IncidentStatus } from "./incident-notice";
import type { FlowWorkflow } from "./incidents";
import { isActiveRun, RunStatus } from "./run-status";
import { useWhen } from "./when";
import { versionLabel } from "./workflow-version";

type GraphTrigger = { kind?: string; eventId?: string; cron?: string };

function TriggerCell({
  slug,
  hasVersion,
}: {
  slug: string;
  hasVersion: boolean;
}) {
  const t = useTranslations("workflows");
  const graph = useResource(
    () =>
      hasVersion
        ? getConductorWorkflowGraph(slug).then(
            (result) => result.graph as { triggers?: GraphTrigger[] } | null,
          )
        : Promise.resolve(null),
    [slug, hasVersion],
  );
  if (graph.error !== undefined) return <NotAvailable />;
  if (graph.data === undefined) return null;
  const [trigger] = graph.data?.triggers ?? [];
  if (!trigger || trigger.kind === "manual") return <>{t("trigger.manual")}</>;
  if (trigger.kind === "event") {
    return (
      <>
        {t("trigger.event_title")}{" "}
        <Code size={13} color="text">
          {trigger.eventId ?? "–"}
        </Code>
      </>
    );
  }
  if (trigger.kind === "cron") {
    const short = trigger.cron ? shortCron(trigger.cron, t) : null;
    return short ? (
      <>{t("trigger.cron_short", { when: short })}</>
    ) : (
      <>
        {t("trigger.cron_title")}{" "}
        <Code size={13} color="text">
          {trigger.cron ?? "–"}
        </Code>
      </>
    );
  }
  return (
    <Code size={13} color="text">
      {trigger.kind}
    </Code>
  );
}

export type WorkflowRowProps = {
  workflow: ConductorWorkflow;
  /** Any run of this page is being followed. */
  locked: boolean;
  running: boolean;
  selected: boolean;
  detail: ReactNode;
  onRun: () => void;
  onHistory: () => void;
  onSaveAsTemplate: () => void;
  onChanged: () => void;
  onActiveRuns: () => void;
  onStatusFailed: (error: unknown) => void;
  /** The row loads its runs anyway; the header reads the last one from here. */
  onLastRun: (slug: string, run: ConductorRun | null) => void;
};

function WorkflowRow({
  workflow,
  locked,
  running,
  selected,
  detail,
  onRun,
  onHistory,
  onSaveAsTemplate,
  onChanged,
  onActiveRuns,
  onStatusFailed,
  onLastRun,
}: WorkflowRowProps) {
  const t = useTranslations("workflows");
  const router = useRouter();
  const when = useWhen();
  const hasVersion = workflow.activeVersionId !== null;
  const runs = useResource(
    () =>
      hasVersion
        ? listConductorRuns(workflow.slug).then((result) => result.runs)
        : Promise.resolve([]),
    [workflow.slug, hasVersion, running],
  );
  const last = runs.data?.[0];
  const active = last ? isActiveRun(last.status) : false;
  const disabled = workflow.status === "disabled";
  const update = workflow.template?.updateAvailable ? workflow.template : null;
  const incident = (workflow as FlowWorkflow).incident ?? null;

  useEffect(() => {
    if (runs.data) onLastRun(workflow.slug, runs.data[0] ?? null);
  }, [runs.data, workflow.slug, onLastRun]);

  const toggle = async () => {
    await setWorkflowStatus(workflow.slug, disabled ? "enabled" : "disabled")
      .then(onChanged)
      .catch(onStatusFailed);
  };

  const remove = async () => {
    await deleteConductorWorkflow(workflow.slug)
      .then(onChanged)
      .catch((error: unknown) => {
        if (apiCode(error) === "conductor.has_active_runs") {
          onActiveRuns();
          return;
        }
        throw error;
      });
  };

  const menu = (start: () => void): MenuItem[] => [
    {
      label: t("workflow.edit"),
      disabled: locked || !hasVersion,
      onSelect: () => router.push(`/flows/workflows/${workflow.slug}`),
    },
    { label: t("workflow.history"), onSelect: onHistory },
    {
      label: t("workflow.save_as_template"),
      disabled: !hasVersion,
      onSelect: onSaveAsTemplate,
    },
    {
      label: disabled ? t("workflow.enable") : t("workflow.disable"),
      onSelect: () => void toggle(),
    },
    { label: t("workflow.delete"), danger: true, onSelect: start },
  ];

  return (
    <Tr muted={disabled} selected={selected} detail={detail}>
      <Td strong>
        <div className="flex flex-col gap-2">
          <span className="text-14 font-medium text-ink">{workflow.name}</span>
          <Code size={12} color="meta">
            {workflow.slug}
          </Code>
        </div>
      </Td>
      <Td>
        {incident ? (
          <IncidentStatus incident={incident} />
        ) : disabled ? (
          <Status tone="rest">{t("workflow.status_disabled")}</Status>
        ) : (
          <Status tone="ok">{t("workflow.status_enabled")}</Status>
        )}
      </Td>
      <Td>
        <TriggerCell slug={workflow.slug} hasVersion={hasVersion} />
      </Td>
      <Td>
        {runs.error !== undefined ? (
          <NotAvailable />
        ) : !last ? (
          runs.data && <Status tone="rest">{t("workflow.never_ran")}</Status>
        ) : last.status === "waiting" ? (
          <Status tone="neutral">{t("workflow.waiting_approval")}</Status>
        ) : (
          <>
            <RunStatus status={last.status} />
            <br />
            <Hint>{when(last.startedAt)}</Hint>
          </>
        )}
      </Td>
      <Td>
        <Code size={13} color="text">
          {versionLabel(workflow, (version) =>
            t("designer.version", { version }),
          )}
        </Code>
        {update && (
          <>
            <br />
            <span className="text-12 text-ink">
              {t("template.update_short", {
                from: update.version,
                to: update.latestVersion,
              })}
            </span>
          </>
        )}
      </Td>
      <Td>
        <div className="flex min-w-0 items-center justify-start gap-6">
          <Button
            size={32}
            icon="play"
            disabled={locked || active}
            onClick={onRun}
          >
            {running ? t("workflow.running") : t("workflow.run")}
          </Button>
          <ConfirmAction
            level={1}
            tone="down"
            title={t("workflow.delete_title", { name: workflow.name })}
            confirmLabel={t("workflow.delete")}
            onConfirm={remove}
            trigger={({ start }) => (
              <Menu label={t("workflow.menu")} items={menu(start)} />
            )}
          >
            {t("workflow.delete_body")}
          </ConfirmAction>
        </div>
      </Td>
    </Tr>
  );
}

export type WorkflowTableProps = Omit<
  WorkflowRowProps,
  | "workflow"
  | "running"
  | "selected"
  | "detail"
  | "onRun"
  | "onHistory"
  | "onSaveAsTemplate"
  | "onActiveRuns"
> & {
  workflows: readonly ConductorWorkflow[];
  runningSlug: string | null;
  selectedSlug: string | null;
  /** Opens directly under the workflow it belongs to. */
  detailFor: (workflow: ConductorWorkflow) => ReactNode;
  onRun: (workflow: ConductorWorkflow) => void;
  onHistory: (workflow: ConductorWorkflow) => void;
  onSaveAsTemplate: (workflow: ConductorWorkflow) => void;
  onActiveRuns: (workflow: ConductorWorkflow) => void;
};

export function WorkflowTable({
  workflows,
  runningSlug,
  selectedSlug,
  detailFor,
  onRun,
  onHistory,
  onSaveAsTemplate,
  onActiveRuns,
  ...rest
}: WorkflowTableProps) {
  const t = useTranslations("workflows");
  return (
    <Pane flush>
      <TableScroll>
        <Table rowHeight={52}>
          <thead>
            <tr>
              <Th>{t("workflow.col_workflow")}</Th>
              <Th className="w-120">{t("workflow.col_status")}</Th>
              <Th className="w-220">{t("workflow.col_trigger")}</Th>
              <Th className="w-170">{t("workflow.col_last_run")}</Th>
              <Th className="w-110">{t("workflow.col_version")}</Th>
              <Th className="w-120" />
            </tr>
          </thead>
          <tbody>
            {workflows.map((workflow) => (
              <WorkflowRow
                key={workflow.id}
                workflow={workflow}
                running={runningSlug === workflow.slug}
                selected={selectedSlug === workflow.slug}
                detail={detailFor(workflow)}
                onRun={() => onRun(workflow)}
                onHistory={() => onHistory(workflow)}
                onSaveAsTemplate={() => onSaveAsTemplate(workflow)}
                onActiveRuns={() => onActiveRuns(workflow)}
                {...rest}
              />
            ))}
          </tbody>
        </Table>
      </TableScroll>
    </Pane>
  );
}
