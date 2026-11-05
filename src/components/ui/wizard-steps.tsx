import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

import { Icon } from "./icon";

export type StepState = "done" | "current" | "failed" | "pending";

export type StepItem = {
  label: ReactNode;
  /** Second line: time, duration, „seit 0:14“. */
  meta?: ReactNode;
  state: StepState;
};

/** The 22 px step mark. Steps have check marks, never dots. */
export function StepBadge({
  state,
  number,
}: {
  state: StepState;
  number: number;
}) {
  if (state === "done") {
    return (
      <span className="box-content inline-flex h-22 w-22 items-center justify-center rounded-keycap bg-line-strong">
        <Icon name="check" size={12} strokeWidth={2} className="text-ink" />
      </span>
    );
  }
  if (state === "failed") {
    return (
      <span className="inline-flex h-22 w-22 items-center justify-center rounded-keycap text-status-danger [border:1.5px_solid_var(--status-danger)]">
        <Icon name="x" size={12} strokeWidth={2} />
      </span>
    );
  }
  if (state === "current") {
    return (
      <span className="inline-flex h-22 w-22 items-center justify-center rounded-keycap text-11 font-semibold text-ink [border:1.5px_solid_var(--ink)]">
        {number}
      </span>
    );
  }
  return (
    <span className="inline-flex h-22 w-22 items-center justify-center rounded-keycap border border-line-strong text-11 text-dim">
      {number}
    </span>
  );
}

function connector(from: StepState, to: StepState) {
  if (to === "current") return "h-1.5 bg-beam";
  return from === "done" && to === "done"
    ? "h-1 bg-text"
    : "h-1 bg-line-strong";
}

const LABEL: Record<StepState, string> = {
  done: "font-normal text-text",
  current: "font-medium text-ink",
  failed: "font-medium text-status-danger",
  pending: "font-normal text-dim",
};

/** Horizontal steps. The line runs from mark to mark, whatever the labels. */
export function WizardSteps({
  steps,
  className,
}: {
  steps: readonly StepItem[];
  className?: string;
}) {
  return (
    <div
      role="list"
      className={cn("flex items-start overflow-x-auto", className)}
    >
      {steps.map((step, index) => {
        const next = steps[index + 1];
        return (
          <div
            key={index}
            role="listitem"
            aria-current={step.state === "current" ? "step" : undefined}
            className={cn("flex min-w-fit flex-col gap-8", next && "flex-1")}
          >
            <div className="flex items-center">
              <StepBadge state={step.state} number={index + 1} />
              {next && (
                <div
                  aria-hidden="true"
                  className={cn(
                    "mx-10 min-w-16 flex-1",
                    connector(step.state, next.state),
                  )}
                />
              )}
            </div>
            <div className={cn("flex flex-col gap-2", next && "pr-16")}>
              <span
                className={cn("text-13 whitespace-nowrap", LABEL[step.state])}
              >
                {step.label}
              </span>
              {step.meta && (
                <span className="text-12 text-meta">{step.meta}</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Vertical steps: onboarding, update, longer chains. */
export function VerticalSteps({ steps }: { steps: readonly StepItem[] }) {
  return (
    <div role="list" className="flex flex-col">
      {steps.map((step, index) => (
        <div
          key={index}
          role="listitem"
          aria-current={step.state === "current" ? "step" : undefined}
          className="flex gap-12"
        >
          <div className="flex w-22 flex-col">
            <StepBadge state={step.state} number={index + 1} />
            {index < steps.length - 1 && (
              <div
                className={cn(
                  "my-3 mr-0 ml-11 min-h-14 w-1 flex-1",
                  step.state === "done" ? "bg-text" : "bg-line-strong",
                )}
              />
            )}
          </div>
          <div className="flex flex-col gap-2 pb-12">
            <span className={cn("text-14", LABEL[step.state])}>
              {step.label}
            </span>
            {step.meta && (
              <span className="text-12 text-meta">{step.meta}</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
