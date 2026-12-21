import { NextIntlClientProvider } from "next-intl";
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { StoreGetResponse } from "@/lib/core/store-types";

import { ConnectSystemModal } from "../agents/connect-system/connect-system-modal";
import agent_connect from "../../../messages/en/agent_connect.json";
import global from "../../../messages/en/global.json";
import plugins from "../../../messages/en/plugins.json";
import { embeddingProblem } from "./embedding-status";
import { PluginHeader } from "./plugin-header";
import { verifyPluginConnection } from "./plugins-api";

vi.mock("@/lib/core/api", async (original) => ({
  ...(await original<typeof import("@/lib/core/api")>()),
  getStorePlugin: async () => ({
    plugin: {
      id: "p",
      name: "Inventory",
      install_state: "installed",
      setup_fields: [],
      readiness: { state: "connection_failed", missing_fields: [] },
    },
  }),
  listStorePlugins: async () => ({ items: [] }),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/components/ui/use-cone-light", () => ({ useConeLight: vi.fn() }));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const Provider = NextIntlClientProvider as unknown as (props: {
  locale: string;
  messages: Record<string, unknown>;
  children?: ReactNode;
}) => ReactNode;

const reload = vi.fn(async () => {});
const request = vi.fn();
let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  reload.mockClear();
  vi.stubGlobal("fetch", request.mockReset());
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

async function render(installed = true, state = "ready") {
  const detail = {
    plugin: {
      id: "@example/inventory",
      name: "Inventory",
      categories: [],
      permissions_summary: {},
      setup_fields: [],
      install_state: installed ? "installed" : "available",
      readiness: { state },
    },
  } as unknown as StoreGetResponse;
  await act(async () =>
    root.render(
      createElement(
        Provider,
        { locale: "en", messages: { global, plugins } },
        createElement(PluginHeader, {
          detail,
          situation: undefined,
          adminOpen: false,
          onToggleAdmin: vi.fn(),
          onReload: reload,
        }),
      ),
    ),
  );
}

function button() {
  return Array.from(host.querySelectorAll("button")).find(
    (item) => item.textContent === plugins.connection.test,
  );
}

it.each([
  [409, { code: "runtime.not_active" }, "not_active"],
  [404, { code: "runtime.not_installed" }, "not_installed"],
  [502, { code: "runtime.verify_failed" }, "failed"],
  [200, { status: "inconclusive" }, "inconclusive"],
  [200, { status: "inconclusive", reason: "no_probe" }, "no_probe"],
] as const)("distinguishes %s %j", async (status, body, verdict) => {
  request.mockResolvedValue(Response.json(body, { status }));
  expect((await verifyPluginConnection("inventory")).verdict).toBe(verdict);
});

it("does not offer a check after a failed start", async () => {
  await render(true, "errored");
  expect(button()).toBeUndefined();
});

it("reloads after a verdict and forgets it on uninstall", async () => {
  await render();
  request.mockResolvedValue(
    Response.json({ status: "rejected", detail: "Denied" }),
  );
  await act(async () => button()!.click());
  expect(host.textContent).toContain("Denied");
  expect(reload).toHaveBeenCalledOnce();
  await render(false);
  expect(host.textContent).not.toContain("Denied");
  await render();
  expect(host.textContent).not.toContain("Denied");
});

it("ignores a late result from a previous installation", async () => {
  const pending = Promise.withResolvers<Response>();
  request.mockReturnValue(pending.promise);
  await render();
  await act(async () => button()!.click());
  await render(false);
  await render();
  await act(async () =>
    pending.resolve(Response.json({ status: "connected" })),
  );
  expect(host.textContent).not.toContain(plugins.connection.connected);
  expect(reload).not.toHaveBeenCalled();
});

it("keeps the removal explanation until reinstalling after a remote uninstall", async () => {
  await render();
  request.mockResolvedValue(
    Response.json({ code: "runtime.not_installed" }, { status: 404 }),
  );
  await act(async () => button()!.click());
  expect(reload).toHaveBeenCalledOnce();
  await render(false);
  expect(host.textContent).toContain(plugins.connection.not_installed);
  await render();
  expect(host.textContent).not.toContain(plugins.connection.not_installed);
});

it("only reports success for the provider publishing the embedding client", () => {
  const active = { activeProviderId: "local", capabilityPublished: true };
  expect(embeddingProblem("local", active)).toBeNull();
  expect(embeddingProblem("other", active)).toBe("embedding_inactive");
  expect(
    embeddingProblem("local", { ...active, capabilityPublished: false }),
  ).toBe("embedding_disabled");
  expect(embeddingProblem("local", null)).toBe("embedding_unknown");
});

it.each([
  [409, "not_active"],
  [404, "not_installed"],
] as const)("explains a %s in the system dialog", async (status, code) => {
  HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function () {
    this.open = false;
  };
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  request.mockResolvedValue(
    Response.json({ code: `runtime.${code}` }, { status }),
  );
  await act(async () =>
    root.render(
      createElement(
        Provider,
        { locale: "en", messages: { global, plugins, agent_connect } },
        createElement(ConnectSystemModal, {
          pluginId: "p",
          onChanged: vi.fn(),
          onClose: vi.fn(),
        }),
      ),
    ),
  );
  const check = Array.from(document.querySelectorAll("dialog button")).find(
    (item) => item.textContent === agent_connect.check.button,
  ) as HTMLButtonElement;
  await act(async () => check.click());
  expect(document.body.textContent).toContain(agent_connect.check[code]);
  expect(check.disabled).toBe(true);
});
