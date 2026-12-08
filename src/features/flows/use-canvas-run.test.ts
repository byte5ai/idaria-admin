import { describe, expect, it } from "vitest";

import type { ConductorRunResult } from "@/lib/core/api";

import { overlayFor } from "./use-canvas-run";

describe("overlayFor", () => {
  it("shows a step's numbers with labels in the reader's locale", () => {
    const result = {
      run: { id: "r1", status: "succeeded", startedAt: "2026-12-08T07:00:00Z" },
      steps: [
        {
          stepId: "remind",
          seq: 1,
          result: {
            summary: [
              {
                key: "reminded",
                label: { en: "would remind", de: "würde erinnern" },
                value: 2,
              },
            ],
            itemCount: 2,
            messageCount: 0,
          },
        },
      ],
    } as unknown as ConductorRunResult;
    expect(
      overlayFor(result, ["remind"], "en").summaries.get("remind")?.[0]?.label,
    ).toBe("would remind");
    expect(
      overlayFor(result, ["remind"], "de").summaries.get("remind")?.[0]?.label,
    ).toBe("würde erinnern");
  });
});
