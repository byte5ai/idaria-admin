import { describe, expect, it } from "vitest";

import {
  agentBinding,
  approvalBlocked,
  grantBindingProblem,
} from "./agent-binding";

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

describe("grantBindingProblem", () => {
  const agent = agentBinding("a1");
  const none = agentBinding(null);
  const unknown = agentBinding(undefined);

  it("needs an agent on a personal grant", () => {
    expect(grantBindingProblem("personal", none)).toBe("no_agent");
    expect(grantBindingProblem("personal", agent)).toBeNull();
    expect(grantBindingProblem("other", none)).toBe("no_agent");
  });

  it("refuses an agent on a service grant", () => {
    expect(grantBindingProblem("service", agent)).toBe("service_with_agent");
    expect(grantBindingProblem("service", none)).toBeNull();
  });

  it("says nothing on an older kernel", () => {
    expect(grantBindingProblem("personal", unknown)).toBeNull();
    expect(grantBindingProblem("service", unknown)).toBeNull();
  });
});

describe("approvalBlocked", () => {
  it("blocks an ask without agent or without declared service", () => {
    expect(approvalBlocked(agentBinding(null), "api.example")).toBe("no_agent");
    expect(approvalBlocked(agentBinding("a1"), null)).toBe("no_service");
  });

  it("allows it otherwise, also when the credential did not load", () => {
    expect(approvalBlocked(agentBinding("a1"), "api.example")).toBeNull();
    expect(approvalBlocked(agentBinding("a1"), undefined)).toBeNull();
    expect(approvalBlocked(agentBinding(undefined), "api.example")).toBeNull();
  });
});
