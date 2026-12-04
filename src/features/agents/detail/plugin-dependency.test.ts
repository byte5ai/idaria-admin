import { describe, expect, it } from "vitest";

import type { Plugin } from "@/lib/core/store-types";

import { dependencyNeedsAction, pluginDependencies } from "./plugin-dependency";

const listed = (over: Partial<Plugin>): Plugin =>
  ({
    id: "p",
    name: "Odoo Connector",
    install_state: "installed",
    ...over,
  }) as Plugin;

const installed = new Map([["p", { name: "Odoo" }]]);

describe("pluginDependencies", () => {
  it("is calm when the parent is installed and ready, assigned or not", () => {
    const store = new Map([
      ["p", listed({ readiness: { state: "ready" } } as Partial<Plugin>)],
    ]);
    const [dependency] = pluginDependencies(["p"], installed, store);
    expect(dependency).toEqual({
      id: "p",
      name: "Odoo Connector",
      stage: "connected",
    });
    expect(dependency && dependencyNeedsAction(dependency)).toBe(false);
  });

  it("asks for the setup when the parent is installed but not connected", () => {
    const store = new Map([
      [
        "p",
        listed({ readiness: { state: "config_required" } } as Partial<Plugin>),
      ],
    ]);
    const [dependency] = pluginDependencies(["p"], installed, store);
    expect(dependency?.stage).toBe("setup");
    expect(dependency && dependencyNeedsAction(dependency)).toBe(true);
  });

  it("asks for the install when the instance does not have the parent", () => {
    const [byStore] = pluginDependencies(
      ["p"],
      new Map(),
      new Map([["p", listed({ install_state: "available" })]]),
    );
    expect(byStore?.stage).toBe("install");
    const [unknown] = pluginDependencies(["q"], new Map(), null);
    expect(unknown).toEqual({ id: "q", name: "q", stage: "install" });
  });

  it("says installed, without a state, when the store could not be read", () => {
    const [dependency] = pluginDependencies(["p"], installed, null);
    expect(dependency).toEqual({ id: "p", name: "Odoo", stage: "installed" });
    expect(dependency && dependencyNeedsAction(dependency)).toBe(false);
  });
});
