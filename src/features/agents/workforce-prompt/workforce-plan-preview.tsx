"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import {
  Hint,
  IconButton,
  InlineNotice,
  Mono,
  Stack,
  VerticalSteps,
} from "@/components/ui";
import { cn } from "@/lib/cn";

import { WorkforceAgentCard } from "./workforce-agent-card";
import type {
  WorkforcePlan,
  WorkforcePlanResult,
  WorkforceStep,
} from "./workforce-plan-api";
import {
  newAgentSlugs,
  planTree,
  type PlanTreeNode,
  type StepRun,
  updateAgent,
  withoutAgent,
  withoutCapability,
  withoutConsultation,
} from "./workforce-plan-logic";

export type WorkforceNames = {
  agent: (slug: string) => string;
  capability: (id: string) => string;
};

const STEP_STATE = {
  pending: "pending",
  running: "current",
  done: "done",
  failed: "failed",
  skipped: "pending",
} as const;

/** One sentence per step: what the call does, in the operator's words. */
export function useStepLabel(names: WorkforceNames) {
  const t = useTranslations("agent_workforce");
  return (step: WorkforceStep): string =>
    t(`step.${step.kind.replace(".", "_")}`, {
      agent: names.agent(step.agent),
      subject:
        step.kind === "agent.capability"
          ? names.capability(step.subject ?? "")
          : names.agent(step.subject ?? ""),
    });
}

/** The steps of a plan, before, during and after a run. */
export function WorkforceStepList({
  runs,
  names,
}: {
  runs: readonly StepRun[];
  names: WorkforceNames;
}) {
  const t = useTranslations("agent_workforce");
  const label = useStepLabel(names);
  return (
    <VerticalSteps
      steps={runs.map((run) => ({
        label: label(run.step),
        state: STEP_STATE[run.state],
        meta:
          run.state === "failed"
            ? run.error
            : run.step.unavailable
              ? t(`step.unavailable_${run.step.unavailable}`)
              : run.state === "skipped"
                ? t("step.skipped")
                : undefined,
      }))}
    />
  );
}

/**
 * One agent of the org chart with its team under it. The lines are borders:
 * a stem down from the lead, a bar across the members, a stem up from each.
 */
function PlanBranch({
  node,
  card,
}: {
  node: PlanTreeNode;
  card: (slug: string) => ReactNode;
}) {
  return (
    <div className="flex flex-col items-center">
      {card(node.slug)}
      {node.children.length > 0 && (
        <>
          <div className="h-16 w-1 bg-line-strong" />
          <div className="flex items-start">
            {node.children.map((child, index) => (
              <div key={child.slug} className="flex flex-col items-center">
                <div className="flex h-16 w-full">
                  <div
                    className={cn(
                      "flex-1",
                      index > 0 && "border-t border-line-strong",
                    )}
                  />
                  <div className="w-1 bg-line-strong" />
                  <div
                    className={cn(
                      "flex-1",
                      index < node.children.length - 1 &&
                        "border-t border-line-strong",
                    )}
                  />
                </div>
                <div className="px-12">
                  <PlanBranch node={child} card={card} />
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Relations({
  plan,
  names,
  disabled,
  onChange,
}: {
  plan: WorkforcePlan;
  names: WorkforceNames;
  disabled: boolean;
  onChange: (plan: WorkforcePlan) => void;
}) {
  const t = useTranslations("agent_workforce");
  if (plan.teams.length === 0 && plan.consultations.length === 0) return null;
  return (
    <Stack gap={8}>
      <span className="text-13 font-medium text-ink">
        {t("preview.relations")}
      </span>
      <ul className="flex flex-col">
        {plan.teams.map((team) => (
          <li
            key={`team:${team.lead}`}
            className="flex min-h-36 items-center gap-8 border-b border-line py-6 text-13 text-text"
          >
            {t("preview.team", {
              lead: names.agent(team.lead),
              members: team.members.map(names.agent).join(", "),
            })}
          </li>
        ))}
        {plan.consultations.map((pair) => (
          <li
            key={`consult:${pair.from}:${pair.to}`}
            className="flex min-h-36 items-center gap-8 border-b border-line text-13 text-text"
          >
            <span className="flex-1">
              {t("preview.consultation", {
                from: names.agent(pair.from),
                to: names.agent(pair.to),
              })}
            </span>
            <IconButton
              icon="x"
              size={26}
              label={t("preview.remove_consultation")}
              disabled={disabled}
              onClick={() =>
                onChange(withoutConsultation(plan, pair.from, pair.to))
              }
            />
          </li>
        ))}
      </ul>
      <Hint>{t("preview.relations_hint")}</Hint>
    </Stack>
  );
}

/**
 * A workforce plan before it is applied: what stays open, the agents as draft
 * cards, their relations, and the calls that would be made.
 */
export function WorkforcePlanPreview({
  result,
  runs,
  names,
  disabled,
  onChange,
}: {
  result: WorkforcePlanResult & { plan: WorkforcePlan };
  runs: readonly StepRun[];
  names: WorkforceNames;
  disabled: boolean;
  onChange: (plan: WorkforcePlan) => void;
}) {
  const t = useTranslations("agent_workforce");
  const { plan, issues, steps } = result;
  const fresh = newAgentSlugs(steps);
  const errors = issues.filter((issue) => issue.severity === "error");
  const warnings = issues.filter((issue) => issue.severity === "warning");

  const card = (slug: string) => {
    const agent = plan.agents.find((entry) => entry.slug === slug);
    // Named by a team only: an agent the instance has and the plan leaves as it is.
    if (!agent) {
      return (
        <div className="flex w-300 flex-col gap-2 rounded-panel border border-line bg-surface p-16">
          <span className="truncate text-15 font-medium text-ink">
            {names.agent(slug)}
          </span>
          <Mono size={12} color="meta">
            {slug}
          </Mono>
          <span className="text-12 text-meta">{t("card.existing")}</span>
        </div>
      );
    }
    return (
      <div className="w-300">
        <WorkforceAgentCard
          agent={agent}
          isNew={fresh.has(agent.slug)}
          capabilityName={names.capability}
          disabled={disabled}
          onChange={(change) => onChange(updateAgent(plan, agent.slug, change))}
          onRemoveCapability={(id) =>
            onChange(withoutCapability(plan, agent.slug, id))
          }
          onRemove={() =>
            onChange(withoutAgent(plan, agent.slug, fresh.has(agent.slug)))
          }
        />
      </div>
    );
  };

  return (
    <Stack gap={16}>
      {plan.summary && (
        <p className="m-0 max-w-[72ch] text-14 leading-[1.5] text-text">
          {plan.summary}
        </p>
      )}
      {errors.length > 0 && (
        <InlineNotice tone="down" title={t("preview.errors_title")}>
          <ul className="m-0 flex list-none flex-col gap-4 p-0">
            {errors.map((issue) => (
              <li key={`${issue.code}:${issue.path}`}>
                {t.has(`issue.${issue.code.replace("workforce.", "")}`)
                  ? t(`issue.${issue.code.replace("workforce.", "")}`)
                  : issue.message}{" "}
                {issue.path && (
                  <Mono size={12} color="meta">
                    {issue.path}
                  </Mono>
                )}
              </li>
            ))}
          </ul>
        </InlineNotice>
      )}
      {plan.open_points.length > 0 && (
        <InlineNotice tone="warn" title={t("preview.open_points_title")}>
          <ul className="m-0 flex list-none flex-col gap-4 p-0">
            {plan.open_points.map((point, index) => (
              <li key={index}>
                {point.agent ? `${names.agent(point.agent)}: ` : ""}
                {point.text}
              </li>
            ))}
          </ul>
        </InlineNotice>
      )}
      {warnings.length > 0 && (
        <InlineNotice tone="info" title={t("preview.warnings_title")}>
          <ul className="m-0 flex list-none flex-col gap-4 p-0">
            {[...new Set(warnings.map((issue) => issue.code))].map((code) => (
              <li key={code}>
                {t.has(`issue.${code.replace("workforce.", "")}`)
                  ? t(`issue.${code.replace("workforce.", "")}`)
                  : (warnings.find((issue) => issue.code === code)?.message ??
                    code)}
              </li>
            ))}
          </ul>
        </InlineNotice>
      )}

      <div className="overflow-x-auto pb-4">
        <div className="flex w-max min-w-full items-start justify-center gap-24">
          {planTree(plan).map((node) => (
            <PlanBranch key={node.slug} node={node} card={card} />
          ))}
        </div>
      </div>

      <Relations
        plan={plan}
        names={names}
        disabled={disabled}
        onChange={onChange}
      />

      <Stack gap={8}>
        <span className="text-13 font-medium text-ink">
          {t("preview.steps", { count: runs.length })}
        </span>
        {runs.length === 0 ? (
          <Hint>
            {t(
              errors.length > 0
                ? "preview.steps_blocked"
                : "preview.steps_none",
            )}
          </Hint>
        ) : (
          <WorkforceStepList runs={runs} names={names} />
        )}
      </Stack>
    </Stack>
  );
}
