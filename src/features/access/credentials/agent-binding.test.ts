import { describe, expect, it } from "vitest";

import { agentBinding } from "./agent-binding";

describe("agentBinding", () => {
  it("is unknown when an older kernel sends no field", () => {
    expect(agentBinding(undefined)).toEqual({ kind: "unknown" });
    expect(agentBinding(undefined, "Mara")).toEqual({ kind: "unknown" });
  });

  it("is none when the kernel reports no agent", () => {
    expect(agentBinding(null)).toEqual({ kind: "none" });
    expect(agentBinding("  ")).toEqual({ kind: "none" });
  });

  it("names the agent, falling back to its id", () => {
    expect(agentBinding("a1", "Mara")).toEqual({
      kind: "agent",
      id: "a1",
      name: "Mara",
    });
    expect(agentBinding("a1", null)).toEqual({ kind: "agent", id: "a1" });
    expect(agentBinding("a1", " ")).toEqual({ kind: "agent", id: "a1" });
  });
});
