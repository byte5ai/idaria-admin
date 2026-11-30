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
 * Whether the draft is a change against what is stored. Compared on the
 * draft, not the body: a triage draft without a main model has no body yet,
 * but it is still unsaved input the person must be told about.
 */
export function routingDirty(
  draft: RoutingDraft,
  saved: RoutingDraft,
): boolean {
  const norm = (value: RoutingDraft) => {
    const main = value.main.trim();
    const triage = value.mode === "triage" ? value.triage.trim() : "";
    const simple = value.mode === "triage" ? value.simple.trim() : "";
    // Without main and triage settings nothing is stored, whatever the mode.
    const empty = main === "" && triage === "" && simple === "";
    return empty ? "" : JSON.stringify([value.mode, main, triage, simple]);
  };
  return norm(draft) !== norm(saved);
}

/**
 * Why the draft cannot be saved. The kernel refuses a routing without a main
 * model (`validateModelRoutingShape`: "modelRouting.main is required"), and
 * dropping the routing instead would silently lose triage mode.
 */
export function routingBlocker(draft: RoutingDraft): "main_required" | null {
  return draft.mode === "triage" && draft.main.trim() === ""
    ? "main_required"
    : null;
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
