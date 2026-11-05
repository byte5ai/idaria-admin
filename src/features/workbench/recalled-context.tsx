"use client";

import { useTranslations } from "next-intl";

import type { RecalledContextSnapshot } from "@/lib/core/chat-sessions";

import { Disclosure } from "./disclosure";

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <h4 className="m-0 text-12 font-medium text-meta">{title}</h4>
      <ul className="m-0 flex list-none flex-col gap-4 p-0 text-13 text-text">
        {children}
      </ul>
    </section>
  );
}

/** What the per-turn probe pulled from earlier sessions. On demand. */
export function RecalledContext({
  recalled,
}: {
  recalled: RecalledContextSnapshot;
}) {
  const t = useTranslations("workbench");
  const { plans, processes, insights } = recalled;
  if (plans.length + processes.length + insights.length === 0) return null;
  return (
    <Disclosure
      label={t("recalled.title", {
        plans: plans.length,
        processes: processes.length,
        insights: insights.length,
      })}
    >
      <div className="flex flex-col gap-10 pl-17">
        {plans.length > 0 && (
          <Section title={t("recalled.plans")}>
            {plans.map((plan) => (
              <li key={plan.planId}>
                {plan.strategy ? `${plan.strategy} · ` : ""}
                <span className="tabular-nums">
                  {t("recalled.progress", {
                    done: plan.doneCount,
                    total: plan.totalCount,
                  })}
                </span>
                {plan.openStepGoals.length > 0 &&
                  ` · ${t("recalled.open")}: ${plan.openStepGoals.join("; ")}`}
              </li>
            ))}
          </Section>
        )}
        {processes.length > 0 && (
          <Section title={t("recalled.processes")}>
            {processes.map((process) => (
              <li key={process.id}>
                {process.title} ·{" "}
                {t("recalled.steps", { count: process.stepCount })}
              </li>
            ))}
          </Section>
        )}
        {insights.length > 0 && (
          <Section title={t("recalled.insights")}>
            {insights.map((insight) => (
              <li key={insight.mkId}>
                {insight.kind}: {insight.summary}
              </li>
            ))}
          </Section>
        )}
      </div>
    </Disclosure>
  );
}
