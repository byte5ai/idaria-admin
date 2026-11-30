import { describe, expect, it } from "vitest";

import { mergePage } from "./merge-pages";

describe("mergePage", () => {
  it("keeps order and skips repeated ids", () => {
    const merged = mergePage(
      [{ id: "a" }, { id: "b" }],
      [{ id: "b" }, { id: "c" }],
    );
    expect(merged.map((item) => item.id)).toEqual(["a", "b", "c"]);
  });

  it("does not mutate its inputs", () => {
    const previous = [{ id: "a" }];
    mergePage(previous, [{ id: "b" }]);
    expect(previous).toHaveLength(1);
  });
});
