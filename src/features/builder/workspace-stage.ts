import type { StepItem } from "@/components/ui";
import { type Draft, isSmokeToolFailure } from "@/lib/core/builder-types";

import { smokeOkSummary } from "./smoke-summary";
import type { BuildState, SmokeState } from "./workspace-context";

export type StageInput = {
  draft: Draft;
  readOnly: boolean;
  build: BuildState;
  smoke: SmokeState | null;
  missingSlots: number;
  missingCredentials: readonly string[];
};

export type PublishBlock =
  | { key: "read_only" }
  | { key: "build" }
  | { key: "slots"; count: number }
  | { key: "credentials"; count: number };

export function publishBlock(input: StageInput): PublishBlock | null {
  if (input.readOnly) return { key: "read_only" };
  if (input.build.phase !== "ok") return { key: "build" };
  if (input.missingSlots > 0)
    return { key: "slots", count: input.missingSlots };
  if (input.missingCredentials.length > 0) {
    return { key: "credentials", count: input.missingCredentials.length };
  }
  return null;
}

export type NextStep =
  | { key: "read_only" }
  | { key: "describe" }
  | { key: "building" }
  | { key: "fix_build" }
  | { key: "slots"; count: number }
  | { key: "smoke_running" }
  | { key: "fix_tool"; tool: string }
  | { key: "fix_activation" }
  | { key: "build_preview" }
  | { key: "credentials"; names: string }
  | { key: "published"; id: string }
  | { key: "ready" };

function isDescribed(draft: Draft): boolean {
  return (
    draft.transcript.length > 0 ||
    Boolean(draft.spec.description) ||
    draft.spec.tools.length > 0
  );
}

function failedTools(smoke: SmokeState | null) {
  return (smoke?.results ?? []).filter((result) =>
    isSmokeToolFailure(result.status),
  );
}

export function nextStep(input: StageInput): NextStep {
  const { draft, build, smoke } = input;
  if (input.readOnly) return { key: "read_only" };
  if (!isDescribed(draft)) return { key: "describe" };
  if (build.phase === "building") return { key: "building" };
  if (build.phase === "failed") return { key: "fix_build" };
  if (input.missingSlots > 0) {
    return { key: "slots", count: input.missingSlots };
  }
  if (smoke?.phase === "running") return { key: "smoke_running" };
  if (smoke?.phase === "failed") {
    const [first] = failedTools(smoke);
    return first
      ? { key: "fix_tool", tool: first.toolId }
      : { key: "fix_activation" };
  }
  if (build.phase === "idle") return { key: "build_preview" };
  if (input.missingCredentials.length > 0) {
    return { key: "credentials", names: input.missingCredentials.join(", ") };
  }
  if (draft.status === "published" && draft.publishedAgentId) {
    return { key: "published", id: draft.publishedAgentId };
  }
  return { key: "ready" };
}

type Translate = (
  key: string,
  values?: Record<string, string | number>,
) => string;

/** What a passed smoke did with the tools: ran, was refused, left out. */
function passedMeta(smoke: SmokeState, t: Translate): string {
  const { key, count, authRejected, skipped } = smokeOkSummary(smoke);
  if (key === "ok_no_tools") return t("stage.test_no_tools");
  if (key === "ok_writes_skipped") return t("stage.test_none_called");
  return [
    count > 0 && t("stage.test_ok", { count }),
    authRejected > 0 && t("stage.test_auth_rejected", { count: authRejected }),
    skipped > 0 && t("stage.test_skipped", { count: skipped }),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** The four stages of the bar. Follows the build, the test and the publish. */
export function pipelineSteps(input: StageInput, t: Translate): StepItem[] {
  const { draft, build, smoke } = input;
  const described = isDescribed(draft);
  const built = build.phase === "ok";
  const failed = failedTools(smoke);
  const smokeFailed = smoke?.phase === "failed";
  const published = draft.status === "published";

  let describeStep: StepItem;
  if (described) {
    describeStep = { label: t("stage.describe"), state: "done" };
  } else {
    describeStep = { label: t("stage.describe"), state: "current" };
  }

  let buildStep: StepItem = { label: t("stage.build"), state: "pending" };
  if (build.phase === "ok") {
    buildStep = {
      label: t("stage.build"),
      state: "done",
      meta: t("stage.build_ok", { buildN: build.buildN }),
    };
  } else if (build.phase === "failed") {
    buildStep = {
      label: t("stage.build"),
      state: "failed",
      meta:
        build.errorCount > 0
          ? t("stage.build_failed", { count: build.errorCount })
          : t("stage.build_failed_plain"),
    };
  } else if (build.phase === "building") {
    buildStep = {
      label: t("stage.build"),
      state: "current",
      meta: t("stage.build_running"),
    };
  } else if (described) {
    buildStep = { label: t("stage.build"), state: "current" };
  }

  let testStep: StepItem = { label: t("stage.test"), state: "pending" };
  if (built) {
    if (smoke?.phase === "ok") {
      testStep = {
        label: t("stage.test"),
        state: input.missingCredentials.length > 0 ? "current" : "done",
        meta: passedMeta(smoke, t),
      };
    } else if (smokeFailed) {
      testStep = {
        label: t("stage.test"),
        state: "failed",
        meta:
          smoke?.reason === "activate_failed"
            ? t("stage.test_activation_failed")
            : t("stage.test_failed", { count: failed.length }),
      };
    } else {
      testStep = {
        label: t("stage.test"),
        state: "current",
        ...(smoke?.phase === "running"
          ? { meta: t("stage.test_running") }
          : {}),
      };
    }
  }

  const publishable = publishBlock(input) === null;
  const publishStep: StepItem = {
    label: t("stage.publish"),
    state: published ? "done" : publishable ? "current" : "pending",
  };

  return [describeStep, buildStep, testStep, publishStep];
}
