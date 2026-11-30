import { describe, expect, it } from "vitest";

import { grantOrder } from "./grant-order";

const entry = (id: string, depends_on: string[] = [], capability = true) => ({
  id,
  depends_on,
  capability,
});

describe("grantOrder", () => {
  it("puts parents before the plugin", () => {
    const catalog = [entry("a", ["b"]), entry("b", ["c"]), entry("c")];
    expect(grantOrder(catalog, "a")).toEqual(["c", "b", "a"]);
  });

  it("skips plugins that are no capability", () => {
    const catalog = [entry("a", ["ch"]), entry("ch", [], false)];
    expect(grantOrder(catalog, "a")).toEqual(["a"]);
    expect(grantOrder(catalog, "ch")).toEqual([]);
  });

  it("survives a dependency cycle", () => {
    const catalog = [entry("a", ["b"]), entry("b", ["a"])];
    expect(grantOrder(catalog, "a")).toHaveLength(2);
  });

  it("keeps a shared parent before everything that needs it", () => {
    const catalog = [
      entry("a", ["b", "c"]),
      entry("b", ["d"]),
      entry("c", ["d"]),
      entry("d"),
    ];
    const order = grantOrder(catalog, "a");
    expect(order.indexOf("d")).toBeLessThan(order.indexOf("b"));
    expect(order.indexOf("d")).toBeLessThan(order.indexOf("c"));
    expect(order.at(-1)).toBe("a");
  });

  it("is empty for an unknown plugin", () => {
    expect(grantOrder([], "x")).toEqual([]);
  });
});
