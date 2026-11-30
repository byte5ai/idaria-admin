import { describe, expect, it } from "vitest";

import { legacyStoreTarget } from "./legacy-store-target";

describe("legacyStoreTarget", () => {
  it("keeps an encoded scoped id in one segment", () => {
    expect(legacyStoreTarget("%40idaria%2Fodoo", {})).toBe(
      "/capabilities/plugins/%40idaria%2Fodoo",
    );
  });

  it("encodes a scoped id that arrived decoded", () => {
    expect(legacyStoreTarget("@idaria/odoo", {})).toBe(
      "/capabilities/plugins/%40idaria%2Fodoo",
    );
  });

  it("carries the OAuth result", () => {
    expect(
      legacyStoreTarget("%40idaria%2Fodoo", {
        connected: "error",
        reason: "a b",
      }),
    ).toBe("/capabilities/plugins/%40idaria%2Fodoo?connected=error&reason=a+b");
  });

  it("refuses what is no plugin id", () => {
    expect(legacyStoreTarget("%2e%2e", {})).toBeNull();
    expect(legacyStoreTarget("%E0%A4%A", {})).toBeNull();
  });
});
