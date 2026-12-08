/**
 * K4a — publishing from the chat leaves a new workflow off; enabling it from
 * the notice turns it on and the notice follows.
 */
import { NextIntlClientProvider } from "next-intl";
import { act, type ComponentProps, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import globalDe from "../../../messages/de/global.json";
import de from "../../../messages/de/workflows.json";
import { ChatScreen } from "./chat-screen";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/flows/workflows/new",
  useSearchParams: () => new URLSearchParams("view=chat"),
}));

const GRAPH = {
  entryStepId: "wait",
  steps: [{ id: "wait", kind: "timer", timer: { duration: "PT1H" } }],
  transitions: [],
  triggers: [{ id: "tr", kind: "manual" }],
};

type Call = { method: string; url: string; body: unknown };

function installKernel() {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      const url = String(input);
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ method, url, body });
      const json = (payload: unknown, status = 200) =>
        new Response(JSON.stringify(payload), {
          status,
          headers: { "content-type": "application/json" },
        });
      if (method === "POST" && url.endsWith("/conductors")) {
        return json(
          {
            workflow: { slug: "belege", name: "Belege", status: "disabled" },
            version: { id: "v1", version: 1 },
          },
          201,
        );
      }
      if (method === "POST" && url.endsWith("/status")) {
        return new Response(null, { status: 204 });
      }
      return json({});
    }),
  );
  return calls;
}

// The screen is passed as the third argument of `createElement`, which
// replaces this placeholder.
const INTL: ComponentProps<typeof NextIntlClientProvider> = {
  locale: "de",
  messages: { workflows: de, global: globalDe },
  onError: () => undefined,
  children: null,
};

let root: Root;
let container: HTMLElement;

async function settle() {
  for (let i = 0; i < 8; i += 1) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}

function button(label: string): HTMLButtonElement {
  const found = [...container.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === label,
  );
  if (!found) throw new Error(`no button ${label}`);
  return found;
}

beforeEach(() => {
  window.localStorage.setItem(
    "idaria.flows.chat-draft",
    JSON.stringify({
      items: [],
      graph: GRAPH,
      slug: "belege",
      name: "Belege",
      connected: {},
      picked: {},
    }),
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
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

describe("ChatScreen publish", () => {
  it("publishes off and enables from the notice", async () => {
    const calls = installKernel();
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await act(async () => {
      root.render(
        createElement(NextIntlClientProvider, INTL, createElement(ChatScreen)),
      );
    });
    await settle();

    await act(async () => button(de.chat.publish).click());
    await settle();

    const publish = calls.find(
      (call) => call.method === "POST" && call.url.endsWith("/conductors"),
    );
    expect(publish?.body).toMatchObject({ slug: "belege", enable: false });
    expect(container.textContent).toContain(de.publish.inactive);

    await act(async () => button(de.workflow.enable).click());
    await settle();

    expect(
      calls.some(
        (call) =>
          call.url.endsWith("/conductors/belege/status") &&
          (call.body as { status?: string }).status === "enabled",
      ),
    ).toBe(true);
    expect(container.textContent).toContain(de.publish.enabled);
    expect(container.textContent).not.toContain(de.publish.inactive);
  });
});
