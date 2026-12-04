import { describe, expect, it } from "vitest";

import type { Plugin, PluginSetupField } from "@/lib/core/store-types";

import {
  connectStage,
  connectStageOfState,
  type PluginWithToolEffects,
  storedEntries,
  toolAccess,
} from "./connect-system-logic";

const plugin = (over: Partial<PluginWithToolEffects>): PluginWithToolEffects =>
  ({
    id: "@acme/erp",
    name: "ERP",
    setup_fields: [],
    ...over,
  }) as PluginWithToolEffects;

const field = (key: string, type: string, required = false): PluginSetupField =>
  ({ key, label: { en: key }, type, required }) as PluginSetupField;

describe("connect system", () => {
  it("reads the stage from install state and readiness", () => {
    expect(connectStage(plugin({ install_state: "available" }))).toBe(
      "install",
    );
    const installed = (state: string) =>
      plugin({
        install_state: "installed",
        readiness: { state, missing_fields: [], verified_at: null },
      } as Partial<Plugin>);
    expect(connectStage(installed("config_required"))).toBe("setup");
    expect(connectStage(installed("connection_failed"))).toBe("setup");
    expect(connectStage(installed("errored"))).toBe("setup");
    expect(connectStage(installed("ready"))).toBe("connected");
    expect(connectStageOfState("not_installed")).toBe("install");
    expect(connectStageOfState("awaiting_llm")).toBe("setup");
    expect(connectStageOfState("ready")).toBe("connected");
  });

  it("lists tools with what they declare, writes first", () => {
    expect(
      toolAccess(
        plugin({ tool_side_effects: { a_read: "read", b_write: "write" } }),
      ),
    ).toEqual([
      { tool: "b_write", effect: "write" },
      { tool: "a_read", effect: "read" },
    ]);
    expect(toolAccess(plugin({}))).toEqual([]);
  });

  it("shows plain values and only the presence of a secret", () => {
    const fields = [
      field("url", "string", true),
      field("page_size", "integer"),
      field("api_key", "secret"),
    ];
    const entries = storedEntries(
      {
        keys: ["api_key", "broker_internal"],
        config_keys: ["url", "page_size", "_privacy_mode"],
        config_values: {
          url: "https://erp.example",
          page_size: "100",
          _privacy_mode: "x",
        },
      },
      fields,
    );
    expect(
      entries.map((entry) => [entry.key, entry.value, entry.essential]),
    ).toEqual([
      ["url", "https://erp.example", true],
      ["page_size", "100", false],
      ["api_key", null, true],
    ]);
  });

  it("never shows a value stored under a secret field", () => {
    const entries = storedEntries(
      { keys: [], config_keys: ["token"], config_values: { token: "s3cret" } },
      [field("token", "secret")],
    );
    expect(entries).toEqual([]);
  });
});
