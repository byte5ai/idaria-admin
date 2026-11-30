import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/core/api";

import { ALLOWABLE_REASONS, retiredErrorKey } from "./retired-turns";

describe("retired turns", () => {
  it("lifts only reasons the next run would not retire again", () => {
    expect(ALLOWABLE_REASONS.has("memory_deleted")).toBe(true);
    expect(ALLOWABLE_REASONS.has("discretion")).toBe(true);
    expect(ALLOWABLE_REASONS.has("hygiene")).toBe(false);
    expect(ALLOWABLE_REASONS.has("no_person_owner")).toBe(false);
  });

  it("maps route codes to catalog keys and falls back", () => {
    const body = JSON.stringify({ code: "bulk.unretire_not_found" });
    expect(retiredErrorKey(new ApiError(404, "x", body))).toBe(
      "bulk_unretire_not_found",
    );
    expect(retiredErrorKey(new ApiError(500, "x", ""))).toBe("failed");
    expect(retiredErrorKey(new Error("boom"))).toBe("failed");
  });
});
