import { describe, expect, it } from "vitest";

import { failedSmokeTools, smokeOkSummary } from "./smoke-summary";
import type { SmokeState } from "./workspace-context";

const result = (toolId: string, status: string) =>
  ({ toolId, status, durationMs: 1 }) as unknown as NonNullable<
    SmokeState["results"]
  >[number];

describe("smokeOkSummary", () => {
  it("says no tools when none are declared", () => {
    expect(
      smokeOkSummary({ phase: "ok", buildN: 1, reason: "no_tools" }).key,
    ).toBe("ok_no_tools");
  });

  it("names a smoke that skipped every write tool", () => {
    const summary = smokeOkSummary({
      phase: "ok",
      buildN: 2,
      reason: "writes_skipped",
      results: [result("a", "skipped"), result("b", "skipped")],
    });
    expect(summary).toEqual({
      key: "ok_writes_skipped",
      count: 2,
      skipped: 2,
      authRejected: 0,
    });
  });

  it("counts skipped and auth-rejected tools apart from clean ones", () => {
    const summary = smokeOkSummary({
      phase: "ok",
      buildN: 3,
      reason: "ok",
      results: [
        result("a", "ok"),
        result("b", "skipped"),
        result("c", "auth_rejected"),
      ],
    });
    expect(summary).toEqual({
      key: "ok",
      count: 1,
      skipped: 1,
      authRejected: 1,
    });
  });
});

describe("failedSmokeTools", () => {
  it("keeps only real failures", () => {
    const failed = failedSmokeTools({
      phase: "failed",
      buildN: 4,
      reason: "tool_failures",
      results: [
        result("a", "ok"),
        result("b", "skipped"),
        result("c", "auth_rejected"),
        result("d", "threw"),
        result("e", "timeout"),
      ],
    });
    expect(failed.map((entry) => entry.toolId)).toEqual(["d", "e"]);
  });
});
