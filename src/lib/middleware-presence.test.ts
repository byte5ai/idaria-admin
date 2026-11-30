import { describe, expect, it } from "vitest";

import { isMissingVerdict } from "./middleware-presence";

describe("isMissingVerdict", () => {
  const codes = ["agent_not_found"];
  it("counts a 404 that names the thing", () => {
    expect(isMissingVerdict(404, { error: "agent_not_found" }, codes)).toBe(
      true,
    );
    expect(isMissingVerdict(404, { code: "agent_not_found" }, codes)).toBe(
      true,
    );
  });
  it("does not count a bare 404, other statuses or no body", () => {
    expect(isMissingVerdict(404, { code: "not_found" }, codes)).toBe(false);
    expect(isMissingVerdict(404, null, codes)).toBe(false);
    expect(isMissingVerdict(401, { error: "agent_not_found" }, codes)).toBe(
      false,
    );
    expect(isMissingVerdict(503, { error: "agent_not_found" }, codes)).toBe(
      false,
    );
  });
});
