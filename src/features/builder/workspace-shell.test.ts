/**
 * Both views of the builder show the same turn state: an open question
 * outranks the heartbeats that go on while the turn waits (#250), and the
 * auto-fix notice stands above either view (#251).
 */
import { NextIntlClientProvider } from "next-intl";
import { act, type ComponentProps, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  BuilderTurnEvent,
  Draft,
  SpecBusEvent,
} from "@/lib/core/builder-types";

import builder from "../../../messages/en/builder.json";
import global from "../../../messages/en/global.json";
import { WorkspaceShell } from "./workspace-shell";

const bus = vi.hoisted(() => ({
  emit: (_event: unknown): void => undefined,
  turn: [] as unknown[],
  query: "",
  wake: (): void => undefined,
}));
vi.mock("./use-spec-events", () => ({
  useSpecEvents: (_id: string, onEvent: (event: unknown) => void) => {
    bus.emit = onEvent;
  },
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/capabilities/builder/d1",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(bus.query),
}));
vi.mock("@/lib/core/api", async (original) => ({
  ...(await original<typeof import("@/lib/core/api")>()),
  getPreviewStatus: vi.fn().mockResolvedValue({ phase: "idle" }),
  getTemplateSlots: vi.fn().mockResolvedValue({ slots: [] }),
  listBuilderModels: vi.fn().mockResolvedValue({ models: [] }),
  listBuilderTemplates: vi.fn().mockResolvedValue({ templates: [] }),
  resolveBuilderClarifyingQuestion: vi.fn().mockResolvedValue({}),
  async *streamBuilderTurn() {
    for (;;) {
      while (bus.turn.length > 0) yield bus.turn.shift();
      await new Promise<void>((resolve) => (bus.wake = resolve));
    }
  },
}));
vi.mock("./use-preview-secrets", () => ({
  usePreviewSecrets: () => ({ keys: [] }),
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
    description: "",
    tools: [],
    setup_fields: [],
    depends_on: [],
    network: { outbound: [] },
  },
} as unknown as Draft;

let root: Root;
let container: HTMLElement;

async function open(mode: "simple" | "extended") {
  // A section in the address opens the advanced view.
  bus.query = mode === "extended" ? "section=chat" : "";
  const props: ComponentProps<typeof NextIntlClientProvider> = {
    locale: "en",
    messages: { global, builder },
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
  expect(
    container.querySelector('nav[aria-label="Draft sections"]') !== null,
  ).toBe(mode === "extended");
}

const emit = (event: Partial<SpecBusEvent>) => act(async () => bus.emit(event));
const stream = (...events: Partial<BuilderTurnEvent>[]) =>
  act(async () => {
    bus.turn.push(...events);
    bus.wake();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

async function send(text: string) {
  const box = container.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    )!.set!.call(box, text);
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () =>
    box.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    ),
  );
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
  bus.turn = [];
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

const HEARTBEAT = {
  type: "heartbeat",
  phase: "tool_running",
  sinceLastActivityMs: 2000,
  currentIteration: 0,
  toolCallsThisIter: 1,
} as const;

describe.each(["simple", "extended"] as const)("%s view", (mode) => {
  it("waits for the decision until the question is answered", async () => {
    await open(mode);
    await send("Ask me");
    await stream(
      { type: "turn_started", turnId: "t1" },
      { type: "tool_use", useId: "u1", toolId: "ask_user_choice", input: {} },
    );
    await emit({
      type: "clarifying_question_required",
      choiceId: "c1",
      question: "Filter by location?",
      options: [
        { value: "yes", label: "Yes" },
        { value: "no", label: "No" },
      ],
    });
    await stream(HEARTBEAT);
    expect(container.textContent).toContain("waiting for your decision …");
    expect(container.textContent).not.toContain("busy …");

    await emit({
      type: "clarifying_question_resolved",
      choiceId: "c1",
      value: "yes",
    });
    expect(container.textContent).not.toContain("waiting for your decision …");
    expect(container.textContent).toContain("busy …");
  });

  it("shows the auto-fix notice once, running and stopped", async () => {
    const count = (text: string) =>
      container.textContent!.split(text).length - 1;
    await open(mode);
    await emit({
      type: "auto_fix_status",
      phase: "triggered",
      kind: "smoke_failed",
      buildN: 37,
    });
    expect(count("Auto-fix running (#37 · smoke)")).toBe(1);
    await emit({
      type: "auto_fix_status",
      phase: "stopped_loop",
      kind: "smoke_failed",
      buildN: 39,
      identicalCount: 3,
    });
    expect(count("Auto-fix stopped after 3 identical errors (smoke)")).toBe(1);
  });
});
