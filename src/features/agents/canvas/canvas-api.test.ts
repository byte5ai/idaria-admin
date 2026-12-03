import { describe, expect, it } from "vitest";

import type { OperatorAgentDto } from "@/lib/core/agents";

import { knownAreas, reportsArea } from "./canvas-api";

const agent = (patch: Record<string, unknown> = {}) =>
  ({ slug: "a", name: "A", ...patch }) as unknown as OperatorAgentDto;

describe("areas of the instance", () => {
  it("lists every area once, sorted, without blanks", () => {
    expect(
      knownAreas([
        agent({ area: "Vertrieb" }),
        agent({ area: " Service " }),
        agent({ area: "Vertrieb" }),
        agent({ area: null }),
        agent({ area: "  " }),
        agent(),
      ]),
    ).toEqual(["Service", "Vertrieb"]);
  });

  it("knows whether the kernel reports areas at all", () => {
    expect(reportsArea(undefined)).toBe(false);
    expect(reportsArea(agent())).toBe(false);
    expect(reportsArea(agent({ area: null }))).toBe(true);
  });
});
