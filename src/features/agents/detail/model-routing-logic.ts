import type {
  AgentNode,
  ModelRoutingConfig,
  ModelRoutingMode,
} from "@/lib/core/agent-builder";
import type { BuilderModelInfo } from "@/lib/core/builder-types";

export type RoutingDraft = {
  mode: ModelRoutingMode;
  main: string;
  triage: string;
  simple: string;
};

export function routingDraftOf(
  routing: ModelRoutingConfig | null,
): RoutingDraft {
  return {
    mode: routing?.mode ?? "single",
    main: routing?.main ?? "",
    triage: routing?.triage ?? "",
    simple: routing?.simple ?? "",
  };
}

/**
 * The body of `PATCH …/model-routing`. Without a main model there is no
 * routing (`null`): the kernel ignores a routing without `main` anyway
 * (`resolveAgentModelRouting`). Triage and simple only travel in triage mode.
 */
export function routingConfigOf(
  draft: RoutingDraft,
): ModelRoutingConfig | null {
  const main = draft.main.trim();
  if (main === "") return null;
  const triage = draft.triage.trim();
  const simple = draft.simple.trim();
  return {
    mode: draft.mode,
    main,
    ...(draft.mode === "triage" && triage ? { triage } : {}),
    ...(draft.mode === "triage" && simple ? { simple } : {}),
  };
}

/**
 * #1901 — the model an empty main means: the one the registry runs the agent
 * on, as long as nothing of the agent's own decides it.
 */
export function platformDefaultModelOf(agent: AgentNode): string | null {
  if (agent.modelRouting?.main) return null;
  if (agent.modelPolicy && typeof agent.modelPolicy.primary !== "string") {
    return null;
  }
  return agent.effectiveModel;
}

/** An explicit model policy primary outranks the routing's main model. */
export function policyOverridesRouting(agent: AgentNode): boolean {
  return (
    agent.modelPolicy !== undefined &&
    typeof agent.modelPolicy.primary !== "string"
  );
}

/** A stored value no installed provider serves any more. */
export function isStaleModel(
  value: string,
  models: readonly BuilderModelInfo[],
): boolean {
  if (value === "") return false;
  return !models.some(
    (model) =>
      model.id === value ||
      model.model_id === value ||
      model.aliases.includes(value),
  );
}
