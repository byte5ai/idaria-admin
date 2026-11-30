import { describe, expect, it } from "vitest";

import {
  engineGrantState,
  type FacilitationEngineLoad,
  facilitatorChannels,
  isFacilitatorReady,
} from "./facilitator-readiness";

const ready: FacilitationEngineLoad = {
  phase: "loaded",
  status: { state: "ready", pluginId: "@idaria/facilitator" },
};

const withPlugins = (enabled?: boolean) => ({
  plugins:
    enabled === undefined
      ? []
      : [{ id: "@idaria/facilitator", enabled, config: {} }],
});

describe("engineGrantState", () => {
  it("reads the facilitator's row for the bound engine", () => {
    expect(engineGrantState(withPlugins(true), ready)).toBe("attached");
    expect(engineGrantState(withPlugins(false), ready)).toBe("disabled");
    expect(engineGrantState(withPlugins(), ready)).toBe("missing");
  });

  it("has nothing to attach without a single engine", () => {
    expect(engineGrantState(withPlugins(true), { phase: "failed" })).toBe(
      "no_engine",
    );
    expect(
      engineGrantState(withPlugins(true), {
        phase: "loaded",
        status: { state: "none" },
      }),
    ).toBe("no_engine");
  });
});

describe("facilitatorChannels", () => {
  it("checks Teams only for Teams", () => {
    expect(
      facilitatorChannels(
        { own_identity_channels: ["teams", "slack"] },
        "missing",
      ),
    ).toEqual({ ready: true, channels: ["slack"] });
    expect(facilitatorChannels({}, "ready")).toEqual({
      ready: true,
      channels: ["teams"],
    });
    expect(facilitatorChannels({}, "provisioning").ready).toBe(false);
  });
});

describe("isFacilitatorReady", () => {
  it("needs identity, a usable engine and the attached grant", () => {
    const agent = { ...withPlugins(true), own_identity_channels: ["discord"] };
    expect(isFacilitatorReady(agent, "missing", ready)).toBe(true);
    expect(isFacilitatorReady(agent, "missing", { phase: "loading" })).toBe(
      false,
    );
    expect(
      isFacilitatorReady({ ...agent, plugins: [] }, "missing", ready),
    ).toBe(false);
  });
});
