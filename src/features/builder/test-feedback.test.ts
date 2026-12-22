/**
 * The workspace says what a missing test credential means and follows
 * credentials stored elsewhere (#262). Both views read the smoke results the
 * same way: a refused placeholder or a skipped write is no failed test (#263).
 */
import { NextIntlClientProvider } from "next-intl";
import { act, type ComponentProps, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/core/api";
import type {
  Draft,
  PreviewStreamEvent,
  RuntimeSmokeReason,
  RuntimeSmokeToolStatus,
  SpecBusEvent,
} from "@/lib/core/builder-types";

import de from "../../../messages/de/builder.json";
import global from "../../../messages/de/global.json";
import { WorkspaceShell } from "./workspace-shell";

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

const server = vi.hoisted(() => ({
  emit: (_event: unknown): void => undefined,
  status: (_status: "open"): void => undefined,
  offline: false,
  keys: [] as string[],
  turn: [] as unknown[],
  query: "",
}));
vi.mock("./use-spec-events", () => ({
  useSpecEvents: (
    _id: string,
    onEvent: (event: unknown) => void,
    onStatus: (status: "open") => void,
  ) => {
    server.emit = onEvent;
    server.status = onStatus;
  },
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/capabilities/builder/d1",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(server.query),
}));
vi.mock("@/lib/core/api", async (original) => ({
  ...(await original<typeof import("@/lib/core/api")>()),
  getPreviewStatus: vi.fn().mockResolvedValue({
    phase: "ok",
    buildN: 1,
    missingSetupKey: "api_token",
  }),
  getPreviewSecretsStatus: vi.fn(async () => {
    if (server.offline) throw new Error("offline");
    return { keys: [...server.keys], persistent: true };
  }),
  refreshPreview: vi.fn(async () => {
    throw new ApiError(
      409,
      "POST failed",
      JSON.stringify({ code: "builder.preview_secret_missing" }),
    );
  }),
  getTemplateSlots: vi.fn().mockResolvedValue({ slots: [] }),
  listBuilderModels: vi.fn().mockResolvedValue({ models: [] }),
  listBuilderTemplates: vi.fn().mockResolvedValue({ templates: [] }),
  async *streamPreviewTurn() {
    yield* server.turn;
  },
}));

const draft = {
  id: "d1-example",
  name: "Fleet",
  status: "draft",
  deletedAt: null,
  codegenModel: "example-model",
  previewModel: "example-model",
  transcript: [],
  previewTranscript: [],
  slots: {},
  spec: {
    id: "@example/fleet",
    name: "Fleet",
    description: "Fleet",
    tools: [
      { id: "list_vehicles", description: "", input: {} },
      { id: "book_vehicle", description: "", input: {} },
    ],
    setup_fields: [
      {
        key: "api_token",
        type: "secret",
        required: true,
        label_localized: { de: "API-Schlüssel", en: "API key" },
      },
      { key: "base_url", type: "string", label: "Adresse" },
    ],
    depends_on: [],
    network: { outbound: [] },
  },
} as unknown as Draft;

let root: Root;
let container: HTMLElement;

async function open(section?: string) {
  server.query = section ? `section=${section}` : "";
  const props: ComponentProps<typeof NextIntlClientProvider> = {
    locale: "de",
    messages: { global, builder: de },
    timeZone: "Europe/Berlin",
    onError: () => undefined,
    children: null,
  };
  await act(async () =>
    root.render(
      createElement(
        NextIntlClientProvider,
        props,
        createElement(WorkspaceShell, { initialDraft: draft }),
      ),
    ),
  );
  await act(async () => undefined);
}

const emit = (event: Partial<SpecBusEvent>) =>
  act(async () => server.emit(event));
const text = () => document.body.textContent ?? "";
const button = (label: string | RegExp) => {
  const found = [...document.querySelectorAll("button")].find((entry) =>
    typeof label === "string"
      ? entry.textContent?.trim() === label
      : label.test(entry.textContent ?? ""),
  );
  if (!found) throw new Error(`no button ${label}`);
  return found;
};
async function type(
  box: HTMLInputElement | HTMLTextAreaElement,
  value: string,
) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(box) as object,
      "value",
    )!.set!.call(box, value);
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  server.keys = [];
  server.offline = false;
  server.turn = [];
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

describe("missing test credential", () => {
  const RAW = "preview: secret 'api_token' is not set";
  const refused: PreviewStreamEvent[] = [
    { type: "build_status", phase: "building" },
    {
      type: "build_status",
      phase: "ok",
      buildN: 2,
      missingSetupKey: "api_token",
    },
    { type: "error", code: "builder.preview_secret_missing", message: RAW },
  ];

  it.each(["extended", "simple"])(
    "names the field and opens the dialog in the %s view",
    async (mode) => {
      await open(mode === "extended" ? "preview" : undefined);
      if (mode === "simple") {
        await act(async () => button(de.button.try_preview).click());
      }
      server.turn = [...refused];
      const box = [...container.querySelectorAll("textarea")].at(-1)!;
      await type(box, "Hallo");
      await act(async () =>
        box.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
        ),
      );
      const notice = "Für die Vorschau fehlt der Test-Zugang „API-Schlüssel“";
      expect(text()).toContain(notice);
      expect(text()).not.toContain(RAW);
      expect(text()).not.toContain(de.failure.provider);

      await act(async () =>
        button(de.failure.credential_missing_action).click(),
      );
      expect(text()).toContain(de.credential.title);

      // Stored in the meantime: the notice has served its purpose.
      server.keys = ["api_token"];
      await emit({ type: "build_status", phase: "building" });
      expect(text()).not.toContain(notice);
    },
  );

  it("shows the notice although the last known status still had the key", async () => {
    server.keys = ["api_token"];
    await open("preview");
    expect(text()).toContain("Secrets (1/2)");
    server.offline = true;
    server.turn = [...refused];
    const box = [...container.querySelectorAll("textarea")].at(-1)!;
    await type(box, "Hallo");
    await act(async () =>
      box.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      ),
    );
    expect(text()).toContain("fehlt der Test-Zugang „API-Schlüssel“");
    expect(text()).toContain("Secrets (0/2)");
  });

  it("names the field after a manual rebuild, until it is stored", async () => {
    await open("preview");
    await act(async () => button(de.button.rebuild).click());
    expect(text()).toContain("fehlt der Test-Zugang „API-Schlüssel“");
    server.keys = ["api_token"];
    await emit({ type: "build_status", phase: "building" });
    expect(text()).not.toContain("fehlt der Test-Zugang");
  });

  it("reads the stored keys again when the event stream comes back", async () => {
    await open("preview");
    server.keys = ["api_token"];
    await act(async () => server.status("open"));
    expect(text()).toContain("Secrets (1/2)");
  });

  it("follows credentials stored elsewhere and keeps the typed values", async () => {
    await open("preview");
    await act(async () => button("Secrets (0/2)").click());
    const url = () =>
      [...document.querySelectorAll<HTMLInputElement>("dialog input")].at(-1)!;
    await type(url(), "http://fleet.example");

    server.keys = ["api_token"];
    await emit({ type: "build_status", phase: "building" });
    expect(text()).toContain("Secrets (1/2)");
    expect(url().value).toBe("http://fleet.example");

    server.keys = [];
    await emit({ type: "build_status", phase: "building" });
    expect(text()).toContain("Secrets (0/2)");
    expect(url().value).toBe("http://fleet.example");
  });
});

describe.each([undefined, "tools"])("smoke results (section %s)", (section) => {
  const smoke = async (
    first: RuntimeSmokeToolStatus,
    second: RuntimeSmokeToolStatus,
    reason: RuntimeSmokeReason,
  ) => {
    await open(section);
    await emit({
      type: "runtime_smoke_status",
      phase: reason === "tool_failures" ? "failed" : "ok",
      buildN: 1,
      reason,
      results: [
        { toolId: "list_vehicles", status: first, durationMs: 1 },
        { toolId: "book_vehicle", status: second, durationMs: 0 },
      ],
    });
  };

  /** The outermost element that shows this tool and no other. */
  const row = (id: string, other: string) =>
    [...container.querySelectorAll("div, button")].find(
      (entry) =>
        entry.textContent?.startsWith(id) && !entry.textContent.includes(other),
    )?.textContent;
  const rows = () => [
    row("list_vehicles", "book_vehicle"),
    row("book_vehicle", "list_vehicles"),
  ];
  const detail = (outcome: "auth_rejected" | "skipped") =>
    section ? "" : de.smoke_tool[`${outcome}_detail`];

  it("tells a refused placeholder and a skipped write from a failure", async () => {
    await smoke("auth_rejected", "skipped", "ok");
    expect(text()).toContain("1 Zugang abgelehnt · 1 nicht aufgerufen");
    expect(rows()).toEqual([
      `list_vehicles${de.smoke_tool.auth_rejected}${detail("auth_rejected")}`,
      `book_vehicle${de.smoke_tool.skipped}${detail("skipped")}`,
    ]);
    expect(text()).not.toMatch(/Tools? ok/);
  });

  it("says that no tool was called when all of them write", async () => {
    await smoke("skipped", "skipped", "writes_skipped");
    expect(text()).toContain("kein Tool aufgerufen");
    expect(rows()).toEqual([
      `list_vehicles${de.smoke_tool.skipped}${detail("skipped")}`,
      `book_vehicle${de.smoke_tool.skipped}${detail("skipped")}`,
    ]);
  });

  it("counts only the tools that ran", async () => {
    await smoke("ok", "skipped", "ok");
    expect(text()).toContain("1 Tool ok · 1 nicht aufgerufen");
    expect(rows()[0]).toBe(`list_vehicles${de.smoke_tool.ok}`);
  });

  it.each(["threw", "timeout", "validation_failed"] as const)(
    "keeps %s a failure",
    async (status) => {
      await smoke(status, "skipped", "tool_failures");
      expect(rows()[0]).toBe(`list_vehicles${de.smoke_tool.failed}`);
      expect(text()).toContain("1 Tool fehlerhaft");
    },
  );
});
