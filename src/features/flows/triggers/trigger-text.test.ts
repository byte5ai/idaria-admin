import { describe, expect, it } from "vitest";

import type { TriggerDto } from "@/lib/core/triggers";

import { pauseReasonKey, scheduleOf, stepKey } from "./trigger-text";

const base = { id: "t1" } as TriggerDto;

describe("stepKey", () => {
  it("maps known engine steps and falls back for new ones", () => {
    expect(stepKey("check:new_activity")).toBe("step.new_activity");
    expect(stepKey("deliver")).toBe("step.deliver");
    expect(stepKey("something:new")).toBe("step.other");
  });
});

describe("pauseReasonKey", () => {
  it("keeps known reasons and groups the rest", () => {
    expect(pauseReasonKey("budget")).toBe("pause_reason.budget");
    expect(pauseReasonKey("surprise")).toBe("pause_reason.other");
    expect(pauseReasonKey(undefined)).toBe("pause_reason.other");
  });
});

describe("scheduleOf", () => {
  const at = (iso: string) => `@${iso}`;

  it("prefers event, then cron, interval and point in time", () => {
    expect(scheduleOf({ ...base, event: "mail" }, at)?.key).toBe(
      "schedule.event",
    );
    expect(scheduleOf({ ...base, cron: "0 9 * * *" }, at)).toEqual({
      key: "schedule.cron",
      values: { cron: "0 9 * * *", timezone: "UTC" },
    });
    expect(scheduleOf({ ...base, everySeconds: 900 }, at)).toEqual({
      key: "schedule.every",
      values: { minutes: 15 },
    });
    expect(scheduleOf({ ...base, at: "2026-12-01T09:00:00Z" }, at)).toEqual({
      key: "schedule.at",
      values: { at: "@2026-12-01T09:00:00Z" },
    });
  });

  it("returns null when nothing says when", () => {
    expect(scheduleOf(base, at)).toBeNull();
  });
});
