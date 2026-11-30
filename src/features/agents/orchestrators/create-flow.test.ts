import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/core/api";

import {
  archetypePluginNotRunning,
  isSlugTaken,
  outcomeSteps,
} from "./create-flow";

describe("outcomeSteps", () => {
  it("marks done, failed and the steps that never ran", () => {
    expect(
      outcomeSteps({
        ok: false,
        slug: "mira",
        failedStep: "grants",
        error: "declined",
        done: ["create", "availability"],
      }),
    ).toEqual([
      { step: "create", state: "done" },
      { step: "identity", state: "pending" },
      { step: "availability", state: "done" },
      { step: "grants", state: "failed" },
      { step: "enable", state: "pending" },
    ]);
  });
});

describe("isSlugTaken", () => {
  const error = (body: Record<string, unknown>) =>
    new ApiError(409, "x", JSON.stringify(body));
  it("reads the codes and the store's plain 409", () => {
    expect(isSlugTaken(error({ error: "slug_taken" }))).toBe(true);
    expect(
      isSlugTaken(
        error({
          error: "config_validation",
          message: "agent 'a' already exists",
        }),
      ),
    ).toBe(true);
    expect(isSlugTaken(error({ error: "config_validation" }))).toBe(false);
  });
});

describe("archetypePluginNotRunning", () => {
  it("names the plugin", () => {
    expect(
      archetypePluginNotRunning(
        new ApiError(
          409,
          "x",
          JSON.stringify({
            error: "archetype_plugin_not_running",
            plugin_id: "@idaria/facilitator",
          }),
        ),
      ),
    ).toBe("@idaria/facilitator");
    expect(archetypePluginNotRunning(new Error("x"))).toBeNull();
  });
});
