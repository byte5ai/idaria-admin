import { describe, expect, it } from "vitest";

import type { AgentNode } from "@/lib/core/agent-builder";
import type { BuilderModelInfo } from "@/lib/core/builder-types";

import {
  isStaleModel,
  platformDefaultModelOf,
  policyOverridesRouting,
  routingConfigOf,
  routingDraftOf,
} from "./model-routing-logic";

const agent = {
  modelRouting: null,
  effectiveModel: "anthropic:claude",
} as unknown as AgentNode;

describe("model routing logic", () => {
  it("sends null without a main model", () => {
    expect(routingConfigOf(routingDraftOf(null))).toBeNull();
  });

  it("drops triage and simple in single mode", () => {
    expect(
      routingConfigOf({
        mode: "single",
        main: " m ",
        triage: "t",
        simple: "s",
      }),
    ).toEqual({ mode: "single", main: "m" });
    expect(
      routingConfigOf({ mode: "triage", main: "m", triage: "t", simple: "" }),
    ).toEqual({ mode: "triage", main: "m", triage: "t" });
  });

  it("names the platform default only while nothing of the agent decides", () => {
    expect(platformDefaultModelOf(agent)).toBe("anthropic:claude");
    expect(
      platformDefaultModelOf({
        ...agent,
        modelRouting: { mode: "single", main: "x" },
      }),
    ).toBeNull();
    const pinned = {
      ...agent,
      modelPolicy: {
        primary: { provider: "openai", model: "gpt" },
        fallback: "none",
      },
    } as AgentNode;
    expect(platformDefaultModelOf(pinned)).toBeNull();
    expect(policyOverridesRouting(pinned)).toBe(true);
    expect(policyOverridesRouting(agent)).toBe(false);
  });

  it("matches ids, bare ids and aliases", () => {
    const models = [
      { id: "a:m1", model_id: "m1", aliases: ["latest"] },
    ] as unknown as BuilderModelInfo[];
    expect(isStaleModel("", models)).toBe(false);
    expect(isStaleModel("m1", models)).toBe(false);
    expect(isStaleModel("latest", models)).toBe(false);
    expect(isStaleModel("gone", models)).toBe(true);
  });
});
