import { describe, expect, it } from "vitest";

import type { ExecutionOverviewDto } from "@/lib/core/agents";

import {
  EMPTY_EXECUTION,
  isExecutionIdle,
  isInstanceStopped,
} from "./execution";

const killSwitch = (level: "instance" | "agent" | "process") => ({
  id: level,
  level,
  agent_slug: null,
  process_id: null,
  reason: "",
  set_by: "op",
  set_at: "2026-11-30T10:00:00Z",
});

describe("isExecutionIdle", () => {
  it("is idle with nothing running, stopped or held", () => {
    expect(isExecutionIdle(EMPTY_EXECUTION)).toBe(true);
    expect(
      isExecutionIdle({ ...EMPTY_EXECUTION, reservations: undefined }),
    ).toBe(true);
  });

  it("is not idle when the discussion listing failed", () => {
    expect(
      isExecutionIdle({ ...EMPTY_EXECUTION, discussions_failed: true }),
    ).toBe(false);
  });

  it("is not idle with a kill switch set", () => {
    const data: ExecutionOverviewDto = {
      ...EMPTY_EXECUTION,
      kill_switches: [killSwitch("agent")],
    };
    expect(isExecutionIdle(data)).toBe(false);
    expect(isInstanceStopped(data)).toBe(false);
    expect(
      isInstanceStopped({ ...data, kill_switches: [killSwitch("instance")] }),
    ).toBe(true);
  });
});
