import { describe, expect, it } from "vitest";

import { sameAvailability } from "./availability-logic";

describe("availability logic", () => {
  it("compares regardless of order", () => {
    expect(
      sameAvailability(
        { everyone: false, channels: ["web", "teams"], principals: ["a", "b"] },
        { everyone: false, channels: ["teams", "web"], principals: ["b", "a"] },
      ),
    ).toBe(true);
    expect(
      sameAvailability(
        { everyone: false, channels: null, principals: [] },
        { everyone: false, channels: [], principals: [] },
      ),
    ).toBe(false);
  });
});
