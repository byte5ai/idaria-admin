import { describe, expect, it } from "vitest";

import { formatInZone, hasOlderRuns } from "./routine-format";

const format = {
  dateTime: (value: Date | number, options?: unknown) =>
    new Intl.DateTimeFormat("en", options as Intl.DateTimeFormatOptions).format(
      value,
    ),
} as Parameters<typeof formatInZone>[2];

describe("formatInZone", () => {
  it("renders in the given zone", () => {
    const iso = "2026-11-30T23:30:00Z";
    expect(formatInZone(iso, "Europe/Berlin", format)).toContain("Dec 1");
    expect(formatInZone(iso, undefined, format)).toContain("Nov 30");
  });
  it("returns the raw instant for an unknown zone", () => {
    expect(formatInZone("2026-11-30T10:00:00Z", "Nowhere/Land", format)).toBe(
      "2026-11-30T10:00:00Z",
    );
  });
});

describe("hasOlderRuns", () => {
  it("is true only for a full page", () => {
    expect(hasOlderRuns(10)).toBe(true);
    expect(hasOlderRuns(9)).toBe(false);
  });
});
