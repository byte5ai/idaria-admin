import { describe, expect, it } from "vitest";

import { isInGraceWindow } from "./webhook-lib";

const NOW = Date.parse("2026-11-30T12:00:00Z");

describe("isInGraceWindow", () => {
  it("is true while the previous secret is still valid", () => {
    expect(
      isInGraceWindow({ secretPreviousUntil: "2026-11-30T12:05:00Z" }, NOW),
    ).toBe(true);
  });
  it("is false once the window has lapsed or nothing was rotated", () => {
    expect(
      isInGraceWindow({ secretPreviousUntil: "2026-11-30T11:59:00Z" }, NOW),
    ).toBe(false);
    expect(isInGraceWindow({ secretPreviousUntil: null }, NOW)).toBe(false);
  });
  it("is false before the clock has started", () => {
    expect(
      isInGraceWindow({ secretPreviousUntil: "2026-11-30T12:05:00Z" }, null),
    ).toBe(false);
  });
});
