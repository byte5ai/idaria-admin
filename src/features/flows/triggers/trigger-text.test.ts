import { describe, expect, it } from "vitest";

import type { PluginJobDto, TriggerDto } from "@/lib/core/triggers";

import { jobTextOf, pauseReasonKey, scheduleOf, stepKey } from "./trigger-text";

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

describe("jobTextOf", () => {
  const at = (iso: string | null) => (iso ? `@${iso}` : "never");
  const job = {
    consecutiveFailures: 0,
    lastRunAt: null,
    nextProbeAt: null,
  } as PluginJobDto;
  const probe = "2026-12-22T09:00:00Z";

  it.each([1, 2])(
    "says a job with %i failures runs again on its schedule (#268)",
    (consecutiveFailures) => {
      expect(
        jobTextOf({ ...job, consecutiveFailures, lastRunAt: probe }, at),
      ).toEqual({
        key: "jobs.failing_on_schedule",
        values: { failures: consecutiveFailures },
      });
    },
  );

  it("names the time of the next attempt once the job backs off", () => {
    expect(
      jobTextOf({ ...job, consecutiveFailures: 3, nextProbeAt: probe }, at),
    ).toEqual({
      key: "jobs.failing",
      values: { failures: 3, next: `@${probe}` },
    });
  });

  it("goes by the probe time, not by the number of failures", () => {
    const key = (consecutiveFailures: number, nextProbeAt: string | null) =>
      jobTextOf({ ...job, consecutiveFailures, nextProbeAt }, at).key;
    expect(key(1, probe)).toBe("jobs.failing");
    expect(key(5, null)).toBe("jobs.failing_on_schedule");
  });

  it("keeps the text of a healthy job and of one that never ran", () => {
    expect(jobTextOf({ ...job, lastRunAt: probe }, at)).toEqual({
      key: "jobs.ok",
      values: { at: `@${probe}` },
    });
    expect(jobTextOf(job, at)).toEqual({
      key: "jobs.ok",
      values: { at: "never" },
    });
  });
});
