import { describe, expect, it } from "vitest";

import type { ArchetypeSettings } from "@/lib/core/archetype-settings";

import {
  engineGrantState,
  facilitatorChannels,
  settingsChangesOf,
  settingsDraftOf,
  uniqueIssues,
} from "./facilitator-logic";

const ready = {
  phase: "loaded",
  status: { state: "ready", pluginId: "@idaria/facilitator" },
} as const;

describe("facilitator logic", () => {
  it("reads the engine grant row", () => {
    expect(engineGrantState({ plugins: [] }, { phase: "loading" })).toBe(
      "no_engine",
    );
    expect(engineGrantState({ plugins: [] }, ready)).toBe("missing");
    expect(
      engineGrantState(
        {
          plugins: [{ id: "@idaria/facilitator", enabled: false, config: {} }],
        },
        ready,
      ),
    ).toBe("disabled");
    expect(
      engineGrantState(
        { plugins: [{ id: "@idaria/facilitator", enabled: true, config: {} }] },
        ready,
      ),
    ).toBe("attached");
    expect(
      engineGrantState(
        { plugins: [] },
        {
          phase: "loaded",
          status: { state: "none" },
        },
      ),
    ).toBe("no_engine");
  });

  it("is ready per channel identity, Teams only when installed", () => {
    const agent = { own_identity_channels: ["teams", "slack"] };
    expect(facilitatorChannels(agent, "provisioning")).toEqual(["slack"]);
    expect(facilitatorChannels(agent, "ready")).toEqual(["teams", "slack"]);
    expect(facilitatorChannels({}, "missing")).toEqual([]);
  });

  const settings: ArchetypeSettings = {
    archetype: "facilitator",
    fields: [
      {
        key: "method",
        type: "enum",
        label: "Method",
        help: null,
        options: [{ value: "consent", label: "Consent" }],
        max_items: null,
      },
      {
        key: "offsets",
        type: "number_list",
        label: "Offsets",
        help: null,
        options: null,
        max_items: 2,
      },
    ],
    values: { offsets: [24, 2] },
  };

  it("drafts unset fields as empty and lists as text", () => {
    expect(settingsDraftOf(settings)).toEqual({ method: "", offsets: "24, 2" });
  });

  it("clears empty fields and refuses bad lists", () => {
    expect(
      settingsChangesOf(settings, { method: "", offsets: "1, 2" }),
    ).toEqual({ ok: true, changes: { method: null, offsets: [1, 2] } });
    expect(
      settingsChangesOf(settings, { method: "consent", offsets: "1,2,3" }),
    ).toEqual({ ok: false, invalid: ["offsets"] });
    expect(settingsChangesOf(settings, { method: "", offsets: "x" })).toEqual({
      ok: false,
      invalid: ["offsets"],
    });
  });

  it("drops duplicate findings", () => {
    const issue = { path: "instructions", rule: "takes_sides", message: "" };
    expect(
      uniqueIssues([issue, { ...issue }, { ...issue, rule: "x" }]),
    ).toHaveLength(2);
  });
});
