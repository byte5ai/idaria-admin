/**
 * #259 — another administrator installed the plugin while the question to
 * remove its package was open: the page shows why nothing was removed and the
 * state the plugin is in now.
 */
import { createElement } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { StoreGetResponse } from "@/lib/core/store-types";
import { useResource } from "@/lib/use-resource";

import de from "../../../messages/de/global.json";
import plugins from "../../../messages/de/plugins.json";
import {
  button,
  click,
  installKernel,
  json,
  mount,
  unmount,
} from "./plugin-data/test-render";
import { PluginHeader } from "./plugin-header";

// jsdom has neither modal dialogs nor popovers.
const elementProto = HTMLElement.prototype as {
  showModal?: () => void;
  close?: () => void;
  showPopover?: () => void;
  hidePopover?: () => void;
};
elementProto.showPopover ??= () => undefined;
elementProto.hidePopover ??= () => undefined;
elementProto.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute("open", "");
};
elementProto.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute("open");
};

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const kernel = { state: "available", refusal: "package.still_installed" };
const detail = () =>
  ({
    install_available: true,
    plugin: {
      id: "@example/fleet",
      name: "Fleet",
      version: "0.1.0",
      install_state: kernel.state,
      removable_package: true,
      permissions_summary: {},
      categories: [],
    },
  }) as unknown as StoreGetResponse;

function Page() {
  const { data, reload } = useResource(async () => detail());
  return data
    ? createElement(PluginHeader, {
        detail: data,
        situation: undefined,
        adminOpen: false,
        onToggleAdmin: () => undefined,
        onReload: reload,
      })
    : null;
}

async function confirmRemoval() {
  const view = await mount(createElement(Page));
  await click(
    view.querySelector<HTMLElement>(
      `[aria-label="${plugins.button.more_actions}"]`,
    )!,
  );
  const entry = [...document.querySelectorAll('[role="menuitem"]')].find((e) =>
    e.textContent?.includes(plugins.remove_package.action),
  ) as HTMLElement;
  await click(entry);
  await click(
    document.querySelector<HTMLElement>('dialog input[type="checkbox"]')!,
  );
  return view;
}

const removeNow = () =>
  click(button(document.body, plugins.remove_package.confirm));

// Reduced motion: a closed dialog leaves no copy for its exit.
beforeEach(() => vi.stubGlobal("matchMedia", () => ({ matches: true })));

afterEach(() => {
  unmount();
  push.mockClear();
  kernel.state = "available";
  kernel.refusal = "package.still_installed";
});

it("explains the conflict on the page and stops offering the removal", async () => {
  installKernel((call) => {
    if (call.method !== "DELETE") return json({}, 404);
    return json({ code: kernel.refusal, message: "raw" }, 409);
  });
  const view = await confirmRemoval();
  kernel.state = "installed";
  await removeNow();

  expect(document.querySelector("dialog")).toBeNull();
  expect(view.textContent).toContain(
    de.error_help.package.still_installed.what,
  );
  expect(view.textContent).toContain(
    de.error_help.package.still_installed.next,
  );
  expect(view.textContent).not.toContain(plugins.install.now);
  await click(
    view.querySelector<HTMLElement>(
      `[aria-label="${plugins.button.more_actions}"]`,
    )!,
  );
  const menu = [...document.querySelectorAll('[role="menuitem"]')].map((e) =>
    e.textContent?.trim(),
  );
  expect(menu).toEqual([plugins.uninstall.action]);
  expect(push).not.toHaveBeenCalled();
});

it("drops the reason when the plugin is uninstalled again by then", async () => {
  installKernel(() => json({ code: kernel.refusal, message: "raw" }, 409));
  const view = await confirmRemoval();
  await removeNow();
  expect(document.querySelector("dialog")).toBeNull();
  expect(view.textContent).not.toContain(
    de.error_help.package.still_installed.what,
  );
});

it("keeps any other failure in the dialog", async () => {
  kernel.refusal = "package.incompatible_core";
  installKernel(() => json({ code: kernel.refusal, message: "raw" }, 409));
  await confirmRemoval();
  await removeNow();
  expect(document.querySelector("dialog")?.textContent).toContain(
    de.error_help.package.incompatible_core.what,
  );
});

it("returns to the list once the package is gone", async () => {
  installKernel(() => new Response(null, { status: 204 }));
  await confirmRemoval();
  await removeNow();
  expect(push).toHaveBeenCalledWith("/capabilities/plugins");
});
