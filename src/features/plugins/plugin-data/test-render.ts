/** Test harness: renders a client component with the plugin catalogues. */
import { NextIntlClientProvider } from "next-intl";
import {
  act,
  type ComponentProps,
  createElement,
  type ReactElement,
} from "react";
import { createRoot, type Root } from "react-dom/client";
import { vi } from "vitest";

import globalDe from "../../../../messages/de/global.json";
import pluginDataDe from "../../../../messages/de/plugin_data.json";
import pluginsDe from "../../../../messages/de/plugins.json";

export const messages = {
  global: globalDe,
  plugin_data: pluginDataDe,
  plugins: pluginsDe,
};

// The element is passed as the third argument of `createElement`, which
// replaces this placeholder.
const INTL: ComponentProps<typeof NextIntlClientProvider> = {
  locale: "de",
  messages,
  timeZone: "Europe/Berlin",
  onError: () => undefined,
  children: null,
};

export type Call = { method: string; url: string; body: unknown };

export function json(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** Stubs `fetch` with a handler and records every call. */
export function installKernel(
  handle: (call: Call) => Response | Promise<Response>,
): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      const call = {
        method: init?.method ?? "GET",
        url: String(input),
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      };
      calls.push(call);
      return handle(call);
    }),
  );
  return calls;
}

export async function settle(): Promise<void> {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}

let root: Root | null = null;
let container: HTMLElement | null = null;

export async function mount(element: ReactElement): Promise<HTMLElement> {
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
  await act(async () => {
    root?.render(createElement(NextIntlClientProvider, INTL, element));
  });
  await settle();
  return container;
}

export function unmount(): void {
  const current = root;
  if (current) act(() => current.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.unstubAllGlobals();
}

export function button(scope: HTMLElement, text: string): HTMLButtonElement {
  const found = [...scope.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === text,
  );
  if (!found) throw new Error(`no button "${text}"`);
  return found;
}

/** Sets a React-controlled input's value the way typing does. */
export async function type(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )?.set;
  await act(async () => {
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

export async function click(element: HTMLElement) {
  await act(async () => element.click());
  await settle();
}
