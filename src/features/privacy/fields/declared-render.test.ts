/**
 * ADR 0430 in the core: the "release anyway" dialog and the take-over of a
 * plugin's declaration, rendered.
 */
import { NextIntlClientProvider } from "next-intl";
import {
  act,
  type ComponentProps,
  createElement,
  type ReactElement,
} from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, type FieldClassificationItem } from "@/lib/core/api";

import global from "../../../../messages/de/global.json";
import de from "../../../../messages/de/privacy_fields.json";
import type { DeclaredPlugin } from "./api";
import { DeclaredPlugins } from "./declared-plugins";
import { noticeOf } from "./field-notice";
import { OverrideAction } from "./override-action";

const FIELD_ID = "0b6a4c1e-2f3d-4e5f-8a9b-0c1d2e3f4a5b";
const OPEN_A = "1c7b5d2f-3a4e-4f60-9b0c-1d2e3f4a5b6c";
const OPEN_B = "2d8c6e3a-4b5f-4a71-8c1d-2e3f4a5b6c7d";

const field = {
  id: FIELD_ID,
  toolName: "crm_write",
  scope: "crm.lead",
  fieldPath: "status",
  label: null,
  valueShape: "text",
  relationModels: [],
  status: "personal",
  reasons: [{ code: "name_hit" }],
  configEntry: "crm_write:crm.lead/status",
  fingerprint: "fp-1",
  decision: null,
  firstSeenAt: "2026-12-01T00:00:00Z",
  lastSeenAt: "2026-12-01T00:00:00Z",
  seenCount: 1,
} as FieldClassificationItem;

const ref = (id: string, fieldPath: string) => ({
  id,
  toolName: "crm_write",
  scope: "crm.lead",
  fieldPath,
  status: "suggested" as const,
});

function plugin(patch: Partial<DeclaredPlugin> = {}): DeclaredPlugin {
  return {
    pluginId: "@idaria/integration-crm",
    tools: [{ toolName: "crm_write", fields: ["code", "status"] }],
    open: 2,
    openFields: [ref(OPEN_A, "code"), ref(OPEN_B, "operation")],
    needsOverride: [],
    needsReview: [],
    covered: 0,
    withdrawn: 0,
    notSeenYet: 0,
    ...patch,
  };
}

// jsdom has no modal dialogs; open and close are enough here.
const dialogProto = HTMLDialogElement.prototype as {
  showModal?: () => void;
  close?: () => void;
};
dialogProto.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute("open", "");
};
dialogProto.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute("open");
};

const INTL: ComponentProps<typeof NextIntlClientProvider> = {
  locale: "de",
  messages: { privacy_fields: de, global },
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

async function render(element: ReactElement) {
  await act(async () => {
    root.render(createElement(NextIntlClientProvider, INTL, element));
  });
  await settle();
}

function button(label: string): HTMLButtonElement {
  const found = [...document.body.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === label,
  );
  if (!found) throw new Error(`no button "${label}"`);
  return found;
}

async function click(element: HTMLElement) {
  await act(async () => element.click());
  await settle();
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    (query: string) =>
      ({
        matches: true,
        media: query,
        addEventListener() {},
        removeEventListener() {},
      }) as unknown as MediaQueryList,
  );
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
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe("release anyway", () => {
  it("confirms only after the check box and keeps an error in the dialog", async () => {
    const onOverride = vi.fn(async () => {
      throw new ApiError(500, "field override: 500", "{}");
    });
    await render(createElement(OverrideAction, { item: field, onOverride }));

    await click(button(de.button.override));
    const confirm = button(de.override.confirm);
    expect(confirm.disabled).toBe(true);
    expect(document.body.textContent).toContain(de.override.body);

    const box = document.body.querySelector<HTMLInputElement>(
      'dialog input[type="checkbox"]',
    );
    if (!box) throw new Error("no check box");
    await click(box);
    expect(button(de.override.confirm).disabled).toBe(false);

    await click(button(de.override.confirm));
    expect(onOverride).toHaveBeenCalledTimes(1);
    // Still open, with the refusal in it.
    expect(document.body.querySelector("dialog[open]")).not.toBeNull();
    expect(button(de.override.confirm)).toBeTruthy();
  });
});

describe("taking a declaration over", () => {
  it("posts exactly the fields the dialog showed", async () => {
    const posts: unknown[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        posts.push(JSON.parse(String(init?.body)));
        return json({
          batchId: "batch-1",
          applied: [],
          skipped: [],
          remaining: 0,
        });
      }),
    );
    const onAccepted = vi.fn();
    const props = {
      error: undefined,
      onRetry: () => undefined,
      onAccepted,
      onGone: () => undefined,
    };
    await render(
      createElement(DeclaredPlugins, { ...props, plugins: [plugin()] }),
    );

    await click(button("Erklärung übernehmen (2 Felder)"));
    expect(document.body.textContent).toContain("operation");

    // The list reloads with a new open field while the dialog is open.
    await render(
      createElement(DeclaredPlugins, {
        ...props,
        plugins: [
          plugin({
            open: 3,
            openFields: [
              ref(OPEN_A, "code"),
              ref(OPEN_B, "operation"),
              ref(FIELD_ID, "next_step"),
            ],
          }),
        ],
      }),
    );
    await click(button("2 Felder übernehmen"));

    expect(posts).toEqual([{ ids: [OPEN_A, OPEN_B] }]);
    expect(onAccepted).toHaveBeenCalledWith(
      expect.objectContaining({ pluginId: "@idaria/integration-crm" }),
    );
  });

  it("reloads the list when the plugin no longer declares anything", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ error: "no_declaration" }, 404)),
    );
    const onGone = vi.fn();
    await render(
      createElement(DeclaredPlugins, {
        plugins: [plugin()],
        error: undefined,
        onRetry: () => undefined,
        onAccepted: () => undefined,
        onGone,
      }),
    );
    await click(button("Erklärung übernehmen (2 Felder)"));
    await click(button("2 Felder übernehmen"));
    expect(onGone).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain(de.error.declared_accept);
  });

  it("offers no take-over when nothing is open", async () => {
    await render(
      createElement(DeclaredPlugins, {
        plugins: [plugin({ open: 0, openFields: [], covered: 2 })],
        error: undefined,
        onRetry: () => undefined,
        onAccepted: () => undefined,
        onGone: () => undefined,
      }),
    );
    expect(document.body.textContent).toContain(de.declared.nothing_open);
    expect(
      [...document.body.querySelectorAll("button")].some((b) =>
        b.textContent?.includes("Erklärung übernehmen"),
      ),
    ).toBe(false);
  });
});

describe("notices of a refused decision", () => {
  const refused = (body: unknown) =>
    new ApiError(409, "x", JSON.stringify(body));

  it("offers the override after a confirm on a field rated personal", () => {
    expect(
      noticeOf(
        refused({
          error: "action_not_allowed",
          status: "personal",
          overridable: true,
        }),
      ),
    ).toEqual({ kind: "overridable" });
    expect(noticeOf(refused({ error: "action_not_allowed" }))).toEqual({
      kind: "not_allowed",
    });
  });

  it("explains an override on a field no longer rated personal", () => {
    expect(
      noticeOf(
        refused({ error: "override_not_applicable", status: "suggested" }),
      ),
    ).toEqual({ kind: "override_not_applicable" });
  });
});
