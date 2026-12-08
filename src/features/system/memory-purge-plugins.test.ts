/** ADR 0426 — the plugin layer's warnings and skipped tables, rendered. */
import { NextIntlClientProvider } from "next-intl";
import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/core/api";

import messages from "../../../messages/de/system_purge.json";
import { MemoryPurgeError, Warning } from "./memory-purge-section";
import { PluginTables } from "./purge-plugin-tables";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const Provider = NextIntlClientProvider as unknown as (props: {
  locale: string;
  messages: Record<string, unknown>;
  children?: ReactNode;
}) => ReactNode;

let container: HTMLDivElement | null = null;

function render(node: ReactNode): HTMLDivElement {
  container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      createElement(
        Provider,
        { locale: "de", messages: { system_purge: messages } },
        node,
      ),
    );
  });
  return container;
}

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  container?.remove();
  container = null;
});

describe("plugin layer of the user purge", () => {
  it("says which plugins still wait for their declaration, ids in mono", () => {
    const view = render(
      createElement(Warning, {
        warning: {
          code: "plugin_data_declarations_pending",
          params: { count: "1", plugins: "@acme/crm" },
        },
      }),
    );
    expect(view.textContent).toContain(
      "Plugins, deren neueste Deklaration personenbezogener Daten noch nicht gespeichert ist: 1.",
    );
    const ids = [...view.querySelectorAll("code")].map((c) => c.textContent);
    expect(ids).toContain("@acme/crm");
  });

  it.each([
    [
      "plugin_count_failed",
      {
        count: "1",
        tables: "@acme/crm/plg_acme_crm_contacts (SQLSTATE class 57)",
      },
      "Tabellen von Plugins, die sich nicht zählen ließen: 1. Gelöscht wird trotzdem:",
    ],
    [
      "plugin_ledger_unreadable",
      { count: "1", plugins: "@acme/crm (SQLSTATE class 55)" },
      "Plugins, deren Migrations-Ledger sich nicht lesen ließ: 1.",
    ],
    [
      "plugin_evidence_unavailable",
      {},
      "Die Migrationen der Plugins ließen sich nicht lesen.",
    ],
  ])("reads %s as a sentence", (code, params, sentence) => {
    const view = render(createElement(Warning, { warning: { code, params } }));
    expect(view.textContent).toContain(sentence);
  });

  it("shows every table state with its reason", () => {
    const view = render(
      createElement(PluginTables, {
        data: {
          tables: [
            {
              pluginId: "@acme/crm",
              table: "plg_acme_crm_people",
              action: "anonymize",
              rows: 4,
            },
          ],
          unreachable: [
            {
              pluginId: "@acme/crm",
              table: "plg_acme_crm_contacts",
              reason: "unique_check_failed",
            },
            {
              pluginId: "@acme/notes",
              table: "plg_acme_notes_people",
              reason: "sql_not_declared",
            },
          ],
          undeclared: [{ pluginId: "@acme/files", tables: 2 }],
          declarationsPending: ["@acme/notes"],
        },
      }),
    );
    const text = view.textContent ?? "";
    const states = messages.plugin_tables.state;
    expect(text).toContain(messages.plugin_tables.title);
    expect(text).toContain("plg_acme_crm_people");
    expect(text).toContain(states.reached);
    expect(text).toContain(messages.plugin_tables.action.anonymize);
    expect(text).toContain(states.unreachable);
    expect(text).toContain(messages.plugin_unreachable.unique_check_failed);
    expect(text).toContain(messages.plugin_unreachable.sql_not_declared);
    expect(text).toContain(states.undeclared);
    expect(text).toContain("2 Tabellen");
    expect(text).toContain(states.pending);
    expect(view.querySelectorAll("tbody tr")).toHaveLength(5);
  });

  it("says when no plugin table is involved", () => {
    const view = render(createElement(PluginTables, { data: {} }));
    expect(view.textContent).toContain(messages.plugin_tables.empty);
  });

  it("renders nothing on a kernel without the block", () => {
    const view = render(createElement(PluginTables, { data: undefined }));
    expect(view.textContent).toBe("");
  });

  it("explains plugin_data_busy and says to try again", () => {
    const view = render(
      createElement(MemoryPurgeError, {
        error: new ApiError(
          409,
          "x",
          JSON.stringify({
            error: "plugin_data_busy",
            message: "plugin data of '@acme/crm' is busy",
          }),
        ),
      }),
    );
    expect(view.textContent).toContain(messages.error.plugin_data_busy);
    expect(view.textContent).toContain(messages.error_todo.plugin_data_busy);
  });

  it("explains plugin_data_purge_failed: nothing deleted, fix and repeat", () => {
    const view = render(
      createElement(MemoryPurgeError, {
        error: new ApiError(
          500,
          "x",
          JSON.stringify({ error: "plugin_data_purge_failed", message: "m" }),
        ),
      }),
    );
    expect(view.textContent).toContain(messages.error.plugin_data_purge_failed);
    expect(view.textContent).toContain(
      messages.error_todo.plugin_data_purge_failed,
    );
  });

  it("shows the result shape without counts or pending declarations", () => {
    const view = render(
      createElement(PluginTables, {
        data: {
          tables: [
            {
              pluginId: "@acme/crm",
              table: "plg_acme_crm_people",
              action: "delete",
              rows: 2,
            },
          ],
          unreachable: [],
          undeclared: [],
        },
      }),
    );
    expect(view.querySelectorAll("tbody tr")).toHaveLength(1);
    expect(view.textContent).toContain(messages.plugin_tables.state.reached);
  });
});
