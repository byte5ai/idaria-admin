/**
 * #61 — switching a server to `service` delegation asks first (ADR-0208):
 * only the confirmed dialog sends `confirm: true`; cancelling sends nothing;
 * back to per user needs no question.
 */
import { NextIntlClientProvider } from "next-intl";
import { act, type ComponentProps, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { McpDelegation, McpServerNode } from "@/lib/core/agent-builder";

import globalDe from "../../../messages/de/global.json";
import de from "../../../messages/de/mcp.json";
import { ServerDelegation } from "./server-auth";

const SERVER = {
  id: "srv-1",
  name: "Pleo",
  transport: "http",
} as unknown as McpServerNode;

/** The kernel side of PUT /delegation: `service` without confirm is a 409. */
function installKernel() {
  const puts: Record<string, unknown>[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_input: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      puts.push(body);
      const json = (payload: unknown, status = 200) =>
        new Response(JSON.stringify(payload), {
          status,
          headers: { "content-type": "application/json" },
        });
      if (body["delegation"] === "service" && body["confirm"] !== true) {
        return json(
          {
            error: "delegation_confirmation_required",
            affects: ["chats", "routines", "workflows"],
          },
          409,
        );
      }
      return json({ id: SERVER.id, delegation: body["delegation"] });
    }),
  );
  return puts;
}

// The component is passed as the third argument of `createElement`, which
// replaces this placeholder.
const INTL: ComponentProps<typeof NextIntlClientProvider> = {
  locale: "de",
  messages: { mcp: de, global: globalDe },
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

async function render(delegation: McpDelegation, onChanged: () => void) {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      createElement(
        NextIntlClientProvider,
        INTL,
        createElement(ServerDelegation, {
          server: SERVER,
          delegation,
          identityResolved: true,
          onChanged: async () => onChanged(),
        }),
      ),
    );
  });
  await settle();
}

/** Buttons live in the container and in the portal of the modal. */
function button(label: string): HTMLButtonElement {
  const found = [...document.body.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === label,
  );
  if (!found) throw new Error(`no button ${label}`);
  return found;
}

function dialogOpen(): boolean {
  return document.body.textContent?.includes(de.confirm.service_text) ?? false;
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

beforeEach(() => {
  // Reduced motion: the modal closes without an exit animation.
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
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe("ServerDelegation", () => {
  it("asks before switching to service and then sends confirm", async () => {
    const puts = installKernel();
    const onChanged = vi.fn();
    await render("per_user", onChanged);

    await act(async () => button(de.delegation.service).click());
    await settle();
    expect(dialogOpen()).toBe(true);
    expect(puts).toEqual([]);

    await act(async () => button(de.button.switch_to_service).click());
    await settle();
    expect(puts).toEqual([{ delegation: "service", confirm: true }]);
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(dialogOpen()).toBe(false);
  });

  it("sends nothing when the question is cancelled", async () => {
    const puts = installKernel();
    const onChanged = vi.fn();
    await render("per_user", onChanged);

    await act(async () => button(de.delegation.service).click());
    await settle();
    await act(async () => button(globalDe.button.cancel).click());
    await settle();

    expect(dialogOpen()).toBe(false);
    expect(puts).toEqual([]);
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("switches back to per user without a question", async () => {
    const puts = installKernel();
    const onChanged = vi.fn();
    await render("service", onChanged);

    await act(async () => button(de.delegation.per_user).click());
    await settle();

    expect(dialogOpen()).toBe(false);
    expect(puts).toEqual([{ delegation: "per_user" }]);
    expect(onChanged).toHaveBeenCalledTimes(1);
  });
});
