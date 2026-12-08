/** ADR 0426 — the plugin layer of a user purge: skipped tables and warnings. */
import { describe, expect, it } from "vitest";

import de from "../../../messages/de/system_purge.json";
import en from "../../../messages/en/system_purge.json";
import {
  PLUGIN_WARNING_CODES,
  pluginTableStates,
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
    for (const reason of [...UNREACHABLE_REASONS, "unknown"]) {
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

describe("pluginTableStates", () => {
  it("is empty for an older kernel without the block", () => {
    expect(pluginTableStates(undefined)).toEqual([]);
    expect(pluginTableStates({})).toEqual([]);
  });

  it("names every state, grouped by plugin", () => {
    expect(
      pluginTableStates({
        tables: [
          {
            pluginId: "@acme/notes",
            table: "plg_acme_notes_people",
            action: "anonymize",
            rows: 3,
            withdrawn: true,
          },
          {
            pluginId: "@acme/crm",
            table: "plg_acme_crm_contacts",
            action: "delete",
            rows: null,
          },
        ],
        unreachable: [
          {
            pluginId: "@acme/crm",
            table: "plg_acme_crm_deals",
            reason: "column_missing",
          },
        ],
        undeclared: [{ pluginId: "@acme/crm", tables: 2 }],
        countFailed: [
          {
            pluginId: "@acme/crm",
            table: "plg_acme_crm_contacts",
            sqlStateClass: "57",
          },
        ],
        declarationsPending: ["@acme/notes"],
      }),
    ).toEqual([
      {
        state: "reached",
        pluginId: "@acme/crm",
        table: "plg_acme_crm_contacts",
        action: "delete",
        rows: null,
        withdrawn: false,
        countFailedClass: "57",
      },
      {
        state: "unreachable",
        pluginId: "@acme/crm",
        table: "plg_acme_crm_deals",
        reason: "column_missing",
      },
      { state: "undeclared", pluginId: "@acme/crm", tables: 2 },
      { state: "pending", pluginId: "@acme/notes" },
      {
        state: "reached",
        pluginId: "@acme/notes",
        table: "plg_acme_notes_people",
        action: "anonymize",
        rows: 3,
        withdrawn: true,
      },
    ]);
  });

  it("keeps a failed count the table list does not name, as reached", () => {
    expect(
      pluginTableStates({
        countFailed: [
          { pluginId: "@acme/p", table: "plg_acme_p_t", sqlStateClass: "42" },
        ],
      }),
    ).toEqual([
      {
        state: "reached",
        pluginId: "@acme/p",
        table: "plg_acme_p_t",
        action: "delete",
        rows: null,
        withdrawn: false,
        countFailedClass: "42",
      },
    ]);
  });

  it("drops malformed entries", () => {
    expect(
      pluginTableStates({
        tables: [{ pluginId: "@acme/p" } as never],
        undeclared: [{ pluginId: "@acme/p" } as never],
        declarationsPending: [7 as never],
      }),
    ).toEqual([]);
  });
});
