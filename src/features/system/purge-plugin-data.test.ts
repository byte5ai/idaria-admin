/** ADR 0426 — the plugin layer of a user purge: skipped tables and warnings. */
import { describe, expect, it } from "vitest";

import de from "../../../messages/de/system_purge.json";
import en from "../../../messages/en/system_purge.json";
import {
  PLUGIN_WARNING_CODES,
  UNREACHABLE_REASONS,
  unreachableReasonKey,
  unreachableTables,
} from "./purge-plugin-data";

describe("unreachableReasonKey", () => {
  it("names unique_check_failed and sql_not_declared", () => {
    expect(unreachableReasonKey("unique_check_failed")).toBe(
      "plugin_unreachable.unique_check_failed",
    );
    expect(unreachableReasonKey("sql_not_declared")).toBe(
      "plugin_unreachable.sql_not_declared",
    );
  });

  it("gives a reason this UI predates the generic text", () => {
    expect(unreachableReasonKey("brand_new")).toBe(
      "plugin_unreachable.unknown",
    );
  });

  it("has a text for every reason in both languages", () => {
    for (const reason of [...UNREACHABLE_REASONS, "unknown", "title"]) {
      expect(de.plugin_unreachable).toHaveProperty(reason);
      expect(en.plugin_unreachable).toHaveProperty(reason);
    }
  });
});

describe("plugin warnings", () => {
  it("has a text for every plugin warning in both languages", () => {
    for (const code of PLUGIN_WARNING_CODES) {
      expect(de.warning).toHaveProperty(code);
      expect(en.warning).toHaveProperty(code);
    }
  });
});

describe("unreachableTables", () => {
  it("reads the skipped tables and drops malformed entries", () => {
    expect(
      unreachableTables({
        unreachable: [
          { pluginId: "@acme/p", table: "plg_acme_p_t", reason: "contested" },
          { pluginId: "@acme/p" } as never,
        ],
      }),
    ).toEqual([
      { pluginId: "@acme/p", table: "plg_acme_p_t", reason: "contested" },
    ]);
  });

  it("is empty for an older kernel without the block", () => {
    expect(unreachableTables(undefined)).toEqual([]);
    expect(unreachableTables({})).toEqual([]);
  });
});
