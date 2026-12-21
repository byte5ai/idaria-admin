import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";

import type { CapabilityProviderRef } from "@/lib/core/store-types";

import { DependencyChain } from "./dependency-chain";
import {
  button,
  click,
  installKernel,
  json,
  messages,
  mount,
  unmount,
} from "./plugin-data/test-render";

HTMLDialogElement.prototype.showModal ??= function () {
  this.setAttribute("open", "");
};
HTMLDialogElement.prototype.close ??= function () {
  this.removeAttribute("open");
};

const copy = messages.plugins;
const fresh: CapabilityProviderRef = {
  id: "connector",
  name: "Connector",
  version: "2.0.0",
  kind: "tool",
  install_state: "available",
  already_installed: false,
  active: false,
};
const inactive = { ...fresh, id: "old", name: "Old", already_installed: true };
const capability = "vehicles@^1";

function review(...providers: CapabilityProviderRef[]) {
  return mount(
    createElement(DependencyChain, {
      targetId: "fleet",
      targetName: "Fleet",
      onClose: () => undefined,
      resolution: {
        unresolved_requires: [capability],
        available_providers: [{ capability, providers }],
      },
    }),
  );
}

const install = (root: HTMLElement) => button(root, copy.chain.install_all);
const cancel = (root: HTMLElement) => button(root, copy.button.cancel);
afterEach(unmount);

describe("plugin prerequisites", () => {
  it("cancels the waiting job without sending values or starting the target", async () => {
    const calls = installKernel(() =>
      json({
        job: {
          id: "waiting",
          setup_schema: {
            fields: [
              { key: "key", type: "secret", label: "API key", required: true },
            ],
          },
        },
      }),
    );
    const root = await review(fresh);
    await click(install(root));
    await click(cancel(root));
    expect(calls.map((c) => c.url.split("/install/")[1])).toEqual([
      "plugins/connector",
      "jobs/waiting/cancel",
    ]);
    expect(root.textContent).toContain(copy.chain.error_todo);
  });

  it("keeps the capability in progress only and names the cancelled step once", async () => {
    installKernel(() =>
      json({ code: "install.system_function_confirmation_required" }, 409),
    );
    const root = await review(fresh);
    await click(install(root));
    expect(root.textContent?.split(capability)).toHaveLength(2);
    await click(cancel(root));
    expect(root.textContent).not.toContain(capability);
    expect(root.textContent?.split(fresh.name)).toHaveLength(2);
  });

  it("offers a fresh provider and blocks an inactive selection before any request", async () => {
    const calls = installKernel(() => json({}));
    const root = await review(inactive, fresh);
    expect(root.querySelector<HTMLInputElement>("input:checked")?.value).toBe(
      fresh.id,
    );
    await click(root.querySelector<HTMLInputElement>("input")!);
    expect(install(root).disabled).toBe(true);
    expect(root.querySelector("a")?.getAttribute("href")).toBe(
      "/capabilities/plugins/old",
    );
    await click(install(root));
    expect(calls).toHaveLength(0);
  });

  it("does not recommend or install a sole inactive provider", async () => {
    const root = await review(inactive);
    expect(install(root).disabled).toBe(true);
    expect(root.textContent).not.toContain(copy.chain.recommended);
    expect(root.querySelector("a")?.textContent).toContain(inactive.name);
  });

  it("skips active prerequisites", async () => {
    const calls = installKernel(() =>
      json({ job: { id: "target", state: "active" } }),
    );
    const root = await review(fresh, { ...inactive, active: true });
    await click(install(root));
    expect(calls.map((c) => c.url.split("/install/")[1])).toEqual([
      "plugins/fleet",
      "jobs/target/configure",
    ]);
  });

  it("still performs an explicit source update before installing the target", async () => {
    const calls = installKernel(() =>
      json({ activated: true, job: { id: "target", state: "active" } }),
    );
    const root = await review({
      ...inactive,
      active: true,
      origin: "plugin_source",
      update_from: "1.0.0",
    });
    await click(install(root));
    expect(calls.map((c) => c.url.split("/install/")[1])).toEqual([
      "source/old?version=2.0.0",
      "plugins/fleet",
      "jobs/target/configure",
    ]);
  });
});
