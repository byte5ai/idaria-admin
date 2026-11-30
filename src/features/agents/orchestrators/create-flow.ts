import {
  AGENT_CREATE_STEPS,
  type AgentCreateResult,
  type AgentCreateStep,
} from "@/lib/core/agent-create-flow";
import { ApiError } from "@/lib/core/api";

export type CreateFailure = Extract<AgentCreateResult, { ok: false }>;

export type OutcomeStep = {
  step: AgentCreateStep;
  state: "done" | "failed" | "pending";
};

/** Every step of the flow and how far it got. Steps it skipped stay pending. */
export function outcomeSteps(result: CreateFailure): OutcomeStep[] {
  return AGENT_CREATE_STEPS.map((step) => ({
    step,
    state: result.done.includes(step)
      ? "done"
      : step === result.failedStep
        ? "failed"
        : "pending",
  }));
}

/** The store's answer to a slug that is taken, under any of its codes. */
export function isSlugTaken(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  if (
    error.code === "agent_slug_taken" ||
    error.code === "slug_taken" ||
    error.code === "duplicate_slug"
  ) {
    return true;
  }
  return (
    error.code === "config_validation" &&
    (error.serverMessage ?? "").includes("already exists")
  );
}

/** The plugin id of a 409 `archetype_plugin_not_running`, or `null`. */
export function archetypePluginNotRunning(error: unknown): string | null {
  if (
    !(error instanceof ApiError) ||
    error.code !== "archetype_plugin_not_running"
  ) {
    return null;
  }
  try {
    const body = JSON.parse(error.body) as { plugin_id?: unknown };
    return typeof body.plugin_id === "string" ? body.plugin_id : null;
  } catch {
    return null;
  }
}
