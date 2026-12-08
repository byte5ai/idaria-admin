/**
 * ADR 0424 — the access section of the plugin page writes the complete set
 * of bindings with the revision of its view, and a stale view is refused
 * and reloaded rather than overwriting a change made elsewhere.
 */
import { NextIntlClientProvider } from "next-intl";
import { act, type ComponentProps, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import de from "../../../messages/de/plugins.json";
import { AccessScopesPane } from "./access-scopes-pane";

type Stored = {
  bindings: Record<string, string[]>;
  revision: string;
  unreadable?: boolean;
  declared?: boolean;
};

const DECLARED = [
  {
    id: "hr.absences",
    label: { en: "Absences", de: "Abwesenheiten" },
    reason: { en: "Who is absent.", de: "Wer abwesend ist." },
  },
  { id: "hr.payroll", label: { en: "Payroll" }, reason: { en: "Pay slips." } },
];

function grantsView(stored: Stored) {
  const declared = stored.declared === false ? [] : DECLARED;
  return {
    id: "p",
    declared: {
      sql: null,
      public_paths: [],
      optional_requires: [],
      access_scopes: declared,
    },
    granted: {
      sql: false,
      sql_ledger: null,
      public_paths: [],
      access_scopes: stored.unreadable
        ? []
        : declared.map((scope) => ({
            scope: scope.id,
            principals: stored.bindings[scope.id] ?? [],
          })),
    },
    state: "active",
    missing: [],
    orphaned_public_paths: [],
    orphaned_access_scopes: [],
    ...(stored.unreadable ? { access_scopes_unreadable: true } : {}),
    last_activation_error: null,
    last_activation_error_at: null,
    revision: stored.revision,
  };
}

function installKernel(stored: Stored) {
  const puts: Record<string, unknown>[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), {
          status,
          headers: { "content-type": "application/json" },
        });
      if (String(input).includes("/roles")) {
        return json({
          roles: [
            {
              key: "hr",
              label: "Personal",
              description: null,
              scope: null,
              holders: [],
            },
          ],
        });
      }
      if ((init?.method ?? "GET") === "GET") return json(grantsView(stored));
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      puts.push(body);
      if (body["expected_revision"] !== stored.revision) {
        return json(
          { code: "runtime.grants_revision_conflict", message: "stale" },
          409,
        );
      }
      stored.bindings = body["access_scopes"] as Record<string, string[]>;
      stored.revision = `${stored.revision}+`;
      return json(grantsView(stored));
    }),
  );
  return puts;
}

const INTL: ComponentProps<typeof NextIntlClientProvider> = {
  locale: "de",
  messages: { plugins: de },
  onError: () => undefined,
  children: null,
};

let root: Root;
let container: HTMLElement;

async function settle() {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}

async function render(onSaved: () => void, expected = true) {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      createElement(
        NextIntlClientProvider,
        INTL,
        createElement(AccessScopesPane, {
          pluginId: "p",
          expected,
          refresh: 0,
          onSaved,
        }),
      ),
    );
  });
  await settle();
}

function button(name: string): HTMLButtonElement {
  const found = [...container.querySelectorAll("button")].find(
    (b) =>
      b.textContent?.trim() === name || b.getAttribute("aria-label") === name,
  );
  if (!found) throw new Error(`no button ${name}`);
  return found;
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
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe("AccessScopesPane", () => {
  it("shows each scope with its people and groups, empty as admins only", async () => {
    installKernel({
      bindings: { "hr.absences": ["role:hr", "user:a@x.de"] },
      revision: "r1",
    });
    await render(vi.fn());
    const text = container.textContent ?? "";
    expect(text).toContain(de.access_scope.title);
    expect(text).toContain("Abwesenheiten");
    expect(text).toContain("Wer abwesend ist.");
    // No German text: English is the fallback.
    expect(text).toContain("Payroll");
    expect(text).toContain("Personal");
    expect(text).toContain("a@x.de");
    expect(text).toContain(de.access_scope.admins_only);
    expect(text).toContain(de.access_scope.admins_hint);
    expect(button(de.access_scope.save).disabled).toBe(true);
  });

  it("saves the complete set with the revision of its view", async () => {
    const stored = {
      bindings: { "hr.absences": ["role:hr", "user:a@x.de"] },
      revision: "r1",
    };
    const puts = installKernel(stored);
    const onSaved = vi.fn();
    await render(onSaved);

    await act(async () => button("role:hr entfernen").click());
    expect(container.textContent).toContain(de.access_scope.unsaved);
    await act(async () => button(de.access_scope.save).click());
    await settle();

    expect(puts).toEqual([
      {
        access_scopes: { "hr.absences": ["user:a@x.de"], "hr.payroll": [] },
        expected_revision: "r1",
      },
    ]);
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain(de.grant.saved);
  });

  it("shows the stored state after a change made elsewhere", async () => {
    const stored = {
      bindings: { "hr.absences": ["role:hr", "user:a@x.de"] },
      revision: "r1",
    };
    const puts = installKernel(stored);
    const onSaved = vi.fn();
    await render(onSaved);

    // Changed in another tab after this view loaded.
    stored.bindings = { "hr.absences": ["role:hr"] };
    stored.revision = "r2";

    await act(async () => button("role:hr entfernen").click());
    await act(async () => button(de.access_scope.save).click());
    await settle();

    expect(puts).toHaveLength(1);
    expect(stored.bindings).toEqual({ "hr.absences": ["role:hr"] });
    expect(container.textContent).toContain(de.grant.conflict_title);
    expect(container.textContent).not.toContain(de.access_scope.save_failed);
    expect(container.textContent).not.toContain("a@x.de");
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it("changes nothing on bindings it could not read", async () => {
    installKernel({ bindings: {}, revision: "r1", unreadable: true });
    await render(vi.fn());
    expect(container.textContent).toContain(de.access_scope.unreadable_title);
    expect(container.textContent).not.toContain(de.access_scope.admins_only);
    expect(container.textContent).not.toContain(de.access_scope.add);
    expect(button(de.access_scope.save).disabled).toBe(true);
  });

  it("shows nothing for a plugin without scopes", async () => {
    installKernel({ bindings: {}, revision: "r1", declared: false });
    await render(vi.fn(), false);
    expect(container.textContent).toBe("");
  });
});
