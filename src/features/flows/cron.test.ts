import { describe, expect, it } from "vitest";

import { scheduleZoneMap, zoneForCron } from "./cron";

describe("schedule zones", () => {
  const zones = scheduleZoneMap([
    { cron: " 0 9 * * 1 ", timezone: "Europe/Berlin" },
  ]);
  it("finds the zone by trimmed cron", () => {
    expect(zoneForCron(zones, "0 9 * * 1")).toBe("Europe/Berlin");
  });
  it("falls back to UTC for an unsaved cron", () => {
    expect(zoneForCron(zones, "5 9 * * 1")).toBe("UTC");
    expect(zoneForCron(scheduleZoneMap(undefined), "x")).toBe("UTC");
  });
});
