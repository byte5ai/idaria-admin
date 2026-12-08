"use client";

import { useTranslations } from "next-intl";

import {
  Code,
  ErrorBlock,
  Hint,
  Row,
  Skeleton,
  Stack,
  TextLink,
} from "@/components/ui";
import type { ConductorRun } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { RunStatus, shortRunId } from "./run-status";
import { useWhen } from "./when";
import { type FollowUps, listFollowUpRuns } from "./workflow-chain-api";
import { readWorkflowTriggerSource, runHref } from "./workflow-trigger";

/** ADR 0435 — the run that started this one through a `workflow` trigger. */
export function RunSourceLink({ run }: { run: ConductorRun }) {
  const t = useTranslations("workflows");
  const source = readWorkflowTriggerSource(run.triggerKind, run.triggerSource);
  if (!source) return null;
  return (
    <Row gap={8} className="flex-wrap">
      <Hint>
        {source.outcome
          ? t(`run_chain.source_${source.outcome}`)
          : t("run_chain.source")}
      </Hint>
      <TextLink
        icon="arrow-right"
        href={runHref(source.sourceWorkflowSlug, source.sourceRunId)}
      >
        <span className="font-mono">{source.sourceWorkflowSlug}</span>
        <span className="font-mono text-meta">
          {shortRunId(source.sourceRunId)}
        </span>
      </TextLink>
      {source.depth !== null && (
        <Hint>{t("run_chain.depth", { depth: source.depth })}</Hint>
      )}
    </Row>
  );
}

/** ADR 0435 — the runs this run started; hidden when no workflow follows it. */
export function RunFollowUps({
  run,
  slug,
}: {
  run: ConductorRun;
  slug: string;
}) {
  const t = useTranslations("workflows");
  const when = useWhen();
  const ended = run.status === "completed" || run.status === "failed";
  const followUps = useResource(
    () =>
      ended
        ? listFollowUpRuns(slug, run.id)
        : Promise.resolve<FollowUps>({ followers: 0, runs: [] }),
    [ended, slug, run.id],
  );
  if (!ended) return null;
  if (followUps.error !== undefined) {
    return (
      <ErrorBlock
        error={followUps.error}
        what={t("run_chain.follow_ups_failed")}
        onRetry={() => void followUps.reload()}
      />
    );
  }
  if (followUps.data === undefined) return <Skeleton height={20} />;
  if (followUps.data.followers === 0) return null;
  return (
    <Stack gap={6}>
      <span className="text-13 font-medium text-meta">
        {t("run_chain.follow_ups")}
      </span>
      {followUps.data.runs.length === 0 ? (
        <Hint>{t("run_chain.follow_ups_none")}</Hint>
      ) : (
        followUps.data.runs.map((item) => (
          <Row key={item.run.id} gap={10} className="flex-wrap">
            <RunStatus status={item.run.status} />
            <TextLink
              icon="arrow-right"
              href={runHref(item.workflowSlug, item.run.id)}
            >
              {item.workflowName}
            </TextLink>
            <Code size={12} color="meta">
              {shortRunId(item.run.id)}
            </Code>
            <Hint>{when(item.run.startedAt)}</Hint>
          </Row>
        ))
      )}
    </Stack>
  );
}
