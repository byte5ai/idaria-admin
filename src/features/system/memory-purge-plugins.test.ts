/** ADR 0426 — the plugin layer's warnings and skipped tables, rendered. */
import { NextIntlClientProvider } from "next-intl";
import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import messages from "../../../messages/de/system_purge.json";
import { PluginUnreachable, Warning } from "./memory-purge-section";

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

afterEach(() => {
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

  it("lists skipped tables with a readable reason", () => {
    const view = render(
      createElement(PluginUnreachable, {
        data: {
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
        },
      }),
    );
    expect(view.textContent).toContain(messages.plugin_unreachable.title);
    expect(view.textContent).toContain("@acme/crm/plg_acme_crm_contacts");
    expect(view.textContent).toContain(
      messages.plugin_unreachable.unique_check_failed,
    );
    expect(view.textContent).toContain(
      messages.plugin_unreachable.sql_not_declared,
    );
  });

  it("renders nothing when no table is skipped", () => {
    const view = render(createElement(PluginUnreachable, { data: undefined }));
    expect(view.textContent).toBe("");
  });
});
