import { describe, expect, it } from "vitest";

import { defaultCurrency, eurPerUsdFor } from "./usage-currency";

const fx = { eurPerUsd: 0.92, date: "2026-11-27", source: "ECB" as const };

describe("usage currency", () => {
  it("defaults to EUR for German and USD otherwise", () => {
    expect(defaultCurrency("de")).toBe("EUR");
    expect(defaultCurrency("en")).toBe("USD");
  });

  it("converts only in EUR and only with a usable rate", () => {
    expect(eurPerUsdFor("EUR", fx)).toBe(0.92);
    expect(eurPerUsdFor("USD", fx)).toBeNull();
    expect(eurPerUsdFor("EUR", null)).toBeNull();
    expect(eurPerUsdFor("EUR", undefined)).toBeNull();
    expect(eurPerUsdFor("EUR", { ...fx, eurPerUsd: 0 })).toBeNull();
  });
});
