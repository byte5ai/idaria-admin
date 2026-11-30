import { describe, expect, it } from "vitest";

import { defaultIdleHours, idleMinutes } from "./idle-threshold";

const bounds = {
  default_idle_minutes: 1440,
  min_idle_minutes: 30,
  max_idle_minutes: 43200,
};

describe("idleMinutes", () => {
  it("converts hours to minutes inside the bounds", () => {
    expect(idleMinutes("24", bounds)).toBe(1440);
    expect(idleMinutes("0.5", bounds)).toBe(30);
    expect(idleMinutes("720", bounds)).toBe(43200);
  });

  it("rejects empty, non numeric and out of range input", () => {
    expect(idleMinutes("", bounds)).toBeNull();
    expect(idleMinutes("abc", bounds)).toBeNull();
    expect(idleMinutes("0.1", bounds)).toBeNull();
    expect(idleMinutes("721", bounds)).toBeNull();
  });
});

describe("defaultIdleHours", () => {
  it("shows the server default in hours", () => {
    expect(defaultIdleHours(bounds)).toBe("24");
  });
});
