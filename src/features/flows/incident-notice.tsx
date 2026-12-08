"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ErrorBlock,
  InlineNotice,
  Stack,
  Status,
} from "@/components/ui";

import {
  acknowledgeIncident,
  type IncidentCategory,
  type WorkflowIncident,
} from "./incidents";
import { useWhen } from "./when";

/** The short cause, for the list's status cell and the notice title. */
export function useIncidentTitle(): (
  incident: WorkflowIncident,
  service?: string,
) => string {
  const t = useTranslations("workflows");
  return (incident, service) =>
    incident.error.category === "auth" && service
      ? t("incident.title_auth_service", { service })
      : t(`incident.category.${incident.error.category}`);
}

export function IncidentStatus({ incident }: { incident: WorkflowIncident }) {
  const t = useTranslations("workflows");
  const when = useWhen();
  const title = useIncidentTitle();
  return (
    <span className="flex flex-col gap-2">
      <Status tone="down">{title(incident)}</Status>
      <span className="text-12 text-meta">
        {t("incident.since", { when: when(incident.openedAt) })}
      </span>
    </span>
  );
}

const RECONNECT: ReadonlySet<IncidentCategory> = new Set(["auth"]);

export type IncidentNoticeProps = {
  incident: WorkflowIncident;
  /** The service of the failed step, when its action names one. */
  service?: string;
  /** Labels of the steps that did not run because of the failure. */
  notRun?: readonly string[];
  /** Opens the failed run. */
  onOpenRun?: () => void;
  onAcknowledged: (incident: WorkflowIncident | null) => void;
};

/**
 * What happened, what it means and what to do. The incident stays until a
 * clean run closes it; acknowledging only says the operator has seen it.
 */
export function IncidentNotice({
  incident,
  service,
  notRun = [],
  onOpenRun,
  onAcknowledged,
}: IncidentNoticeProps) {
  const t = useTranslations("workflows");
  const when = useWhen();
  const title = useIncidentTitle();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(undefined);

  const acknowledge = async () => {
    setBusy(true);
    setFailure(undefined);
    await acknowledgeIncident(incident.workflowSlug)
      .then(onAcknowledged)
      .catch((error: unknown) => setFailure(error));
    setBusy(false);
  };

  const acknowledged = incident.acknowledgedAt !== null;

  return (
    <Stack gap={8}>
      <InlineNotice
        tone="down"
        title={`${title(incident, service)} · ${t("incident.since", {
          when: when(incident.openedAt, true),
        })}`}
        actions={
          <>
            {RECONNECT.has(incident.error.category) && (
              <Button size={32} icon="arrow-right" href="/capabilities/mcp">
                {service
                  ? t("incident.reconnect_service", { service })
                  : t("incident.reconnect")}
              </Button>
            )}
            {onOpenRun && incident.lastRunId && (
              <Button size={32} variant="ghost" onClick={onOpenRun}>
                {t("incident.open_run")}
              </Button>
            )}
            {!acknowledged && (
              <Button
                size={32}
                variant="ghost"
                loading={busy}
                onClick={() => void acknowledge()}
              >
                {t("incident.acknowledge")}
              </Button>
            )}
          </>
        }
      >
        <span className="flex flex-col gap-4">
          <span>
            {t("incident.failures", { count: incident.failureCount })}
            {notRun.length > 0 &&
              ` ${t("incident.not_run", {
                count: notRun.length,
                steps: notRun.slice(0, 3).join(", "),
              })}`}
          </span>
          <span>{t(`incident.todo.${incident.error.category}`)}</span>
          {incident.error.message && (
            <span className="text-13 break-words text-meta">
              {incident.error.message}
            </span>
          )}
          {acknowledged && (
            <span className="text-13 text-meta">
              {t("incident.acknowledged", {
                who: incident.acknowledgedBy ?? "–",
                when: when(incident.acknowledgedAt ?? "", true),
              })}
            </span>
          )}
        </span>
      </InlineNotice>
      {failure !== undefined && <ErrorBlock error={failure} />}
    </Stack>
  );
}
