"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ConfirmAction,
  Divider,
  Hint,
  KeyValueRow,
  Pane,
  Stack,
  Status,
} from "@/components/ui";
import {
  resetAgentTeamsIdentity,
  type ResetAgentTeamsIdentityResponse,
  type TeamsResetScope,
} from "@/lib/core/agents";

const CONSEQUENCES = ["app", "bot", "catalog", "installs"] as const;
const OUTCOME_TONE = {
  removed: "neutral",
  "already-absent": "rest",
  skipped: "rest",
  blocked: "warn",
  failed: "down",
} as const;

function ResetReport({ report }: { report: ResetAgentTeamsIdentityResponse }) {
  const t = useTranslations("orchestrators");
  const complete = report.status === "reset";
  const detailKey = (detail: string) => `teams_reset.details.${detail}`;
  return (
    <Stack gap={8}>
      <Status tone={complete ? "ok" : "warn"}>
        {complete
          ? t(
              report.scope === "identity"
                ? "teams_reset.result_complete_identity"
                : "teams_reset.result_complete",
            )
          : t("teams_reset.result_incomplete", {
              step: report.stoppedAt
                ? t(`teams_reset.steps.${report.stoppedAt}`)
                : "",
            })}
      </Status>
      {report.steps.map((step) => (
        <KeyValueRow
          key={step.step}
          label={t(`teams_reset.steps.${step.step}`)}
        >
          <span className="flex flex-col gap-2">
            <Status tone={OUTCOME_TONE[step.outcome]}>
              {t(`teams_reset.outcomes.${step.outcome.replaceAll("-", "_")}`)}
            </Status>
            {step.detail && (
              <Hint>
                {t.has(detailKey(step.detail))
                  ? t(detailKey(step.detail))
                  : step.detail}
              </Hint>
            )}
          </span>
        </KeyValueRow>
      ))}
    </Stack>
  );
}

/** Both variants delete for good; the depth of the safeguard differs. */
export function TeamsResetPane({
  slug,
  botSlug,
  state,
  running,
  onDone,
}: {
  slug: string;
  botSlug: string;
  state: string;
  running: boolean;
  onDone: () => Promise<void>;
}) {
  const t = useTranslations("orchestrators");
  const [report, setReport] = useState<ResetAgentTeamsIdentityResponse | null>(
    null,
  );

  async function reset(scope: TeamsResetScope) {
    const result = await resetAgentTeamsIdentity(slug, scope);
    setReport(result);
    await onDone();
  }

  const list = (extra?: string) => (
    <ul className="m-0 flex list-disc flex-col gap-6 pl-18 text-14 leading-[1.5] text-text">
      {CONSEQUENCES.map((key) => (
        <li key={key}>{t(`teams_reset.consequence_${key}`)}</li>
      ))}
      {extra && <li>{extra}</li>}
    </ul>
  );

  return (
    <Pane
      title={t("teams_reset.heading")}
      description={t("teams.reset_locked")}
      pad={20}
      gap={16}
    >
      <Stack>
        <div className="flex min-w-0 items-center justify-between gap-12">
          <div className="flex min-w-0 flex-col gap-4">
            <span className="text-14 font-medium text-ink">
              {t("teams.reset_run")}
            </span>
            <Hint>{t("teams.reset_run_hint")}</Hint>
          </div>
          <ConfirmAction
            level={2}
            tone="down"
            title={t("teams_reset.confirm_heading")}
            confirmLabel={t("teams_reset.confirm_run")}
            acknowledgeLabel={t("teams_reset.acknowledge")}
            onConfirm={() => reset("run")}
            trigger={({ start, busy }) => (
              <Button
                size={32}
                variant="danger"
                disabled={running || state === "pending"}
                loading={busy}
                onClick={start}
              >
                {t("teams.reset_run")}
              </Button>
            )}
          >
            <Stack gap={8}>
              {list()}
              <Hint>{t("teams_reset.keeps_hint")}</Hint>
            </Stack>
          </ConfirmAction>
        </div>
        <Divider />
        <div className="flex min-w-0 items-center justify-between gap-12">
          <div className="flex min-w-0 flex-col gap-4">
            <span className="text-14 font-medium text-ink">
              {t("teams.reset_identity")}
            </span>
            <Hint>{t("teams.reset_identity_hint")}</Hint>
          </div>
          <ConfirmAction
            level={3}
            tone="down"
            title={t("teams_reset.confirm_heading_identity")}
            confirmLabel={t("teams_reset.confirm_identity")}
            acknowledgeLabel={t("teams_reset.acknowledge_identity")}
            typeValue={botSlug}
            typeLabel={t("teams_reset.slug_confirm_label", { slug: botSlug })}
            onConfirm={() => reset("identity")}
            trigger={({ start, busy }) => (
              <Button
                size={32}
                variant="danger"
                disabled={running}
                loading={busy}
                onClick={start}
              >
                {t("teams.reset_identity")}
              </Button>
            )}
          >
            <Stack gap={8}>
              {list(t("teams_reset.consequence_identity"))}
              <Hint>{t("teams_reset.drops_hint")}</Hint>
            </Stack>
          </ConfirmAction>
        </div>
        {report && (
          <>
            <Divider />
            <ResetReport report={report} />
          </>
        )}
      </Stack>
    </Pane>
  );
}
