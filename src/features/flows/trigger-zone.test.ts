/**
 * K4a — a cron trigger names its IANA zone (Core #2565, ADR 0250). The
 * designer sends it only for cron triggers (the kernel refuses it on others)
 * and only when it is known, so a republish never overwrites a stored zone.
 */
import { describe, expect, it } from "vitest";

import {
  initialZone,
  KEEP_ZONE,
  scheduleZoneMap,
  zoneChoices,
  zoneFieldValue,
  zoneFromField,
} from "./cron";
import { EMPTY_TRIGGER, hydrateGraph, serializeGraph } from "./graph";

const triggerOf = (graph: unknown) =>
  (graph as { triggers: Record<string, unknown>[] }).triggers[0];

const cronGraph = (timezone?: string) => ({
  entryStepId: "",
  steps: [],
  transitions: [],
  triggers: [
    {
      id: "tr",
      kind: "cron",
      cron: "30 9 * * 1-5",
      ...(timezone ? { timezone } : {}),
    },
  ],
});

describe("cron trigger zone", () => {
  it("reads the zone a graph names", () => {
    expect(hydrateGraph(cronGraph("Europe/Berlin"))?.trigger.timezone).toBe(
      "Europe/Berlin",
    );
    expect(hydrateGraph(cronGraph())?.trigger.timezone).toBeNull();
  });

  it("sends the zone with a cron trigger, UTC included", () => {
    for (const zone of ["Europe/Berlin", "UTC"]) {
      const trigger = {
        ...EMPTY_TRIGGER,
        kind: "cron" as const,
        cron: "0 9 * * *",
        timezone: zone,
      };
      expect(triggerOf(serializeGraph([], [], trigger))).toEqual({
        id: "tr",
        kind: "cron",
        cron: "0 9 * * *",
        timezone: zone,
      });
    }
  });

  it("sends no zone while it is unknown", () => {
    const trigger = {
      ...EMPTY_TRIGGER,
      kind: "cron" as const,
      cron: "0 9 * * *",
    };
    expect(triggerOf(serializeGraph([], [], trigger))).not.toHaveProperty(
      "timezone",
    );
  });

  it("drops the zone when the trigger is no longer cron", () => {
    const hydrated = hydrateGraph(cronGraph("Europe/Berlin"));
    if (!hydrated) throw new Error("no graph");
    const manual = { ...hydrated.trigger, kind: "manual" as const };
    expect(triggerOf(serializeGraph([], [], manual))).toEqual({
      id: "tr",
      kind: "manual",
    });
  });

  it("starts from the named zone, else the stored one, else unknown", () => {
    const stored = scheduleZoneMap([
      { cron: "30 9 * * 1-5", timezone: "Europe/Vienna" },
    ]);
    expect(initialZone("Europe/Berlin", "30 9 * * 1-5", stored)).toBe(
      "Europe/Berlin",
    );
    expect(initialZone(null, "30 9 * * 1-5", stored)).toBe("Europe/Vienna");
    expect(initialZone(null, "0 8 * * *", stored)).toBe("UTC");
    expect(initialZone(null, "30 9 * * 1-5", null)).toBeNull();
  });

  it("offers UTC first and keeps an unlisted current zone", () => {
    expect(zoneChoices("UTC", ["Europe/Berlin", "UTC"])).toEqual([
      "UTC",
      "Europe/Berlin",
    ]);
    expect(zoneChoices("Etc/GMT-1", ["Europe/Berlin"])).toEqual([
      "Etc/GMT-1",
      "UTC",
      "Europe/Berlin",
    ]);
  });

  it("offers to keep an unknown stored zone instead of showing UTC", () => {
    expect(zoneFieldValue(null, null, "0 9 * * *")).toBe(KEEP_ZONE);
    expect(zoneFromField(KEEP_ZONE)).toBeNull();
    expect(zoneFromField("UTC")).toBe("UTC");
    expect(zoneFieldValue(null, {}, "0 9 * * *")).toBe("UTC");
    expect(zoneFieldValue("Europe/Berlin", null, "0 9 * * *")).toBe(
      "Europe/Berlin",
    );
  });
});
