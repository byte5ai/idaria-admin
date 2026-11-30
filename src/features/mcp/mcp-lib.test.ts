import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/core/api";

import { existingBinding } from "./mcp-lib";

const stored = {
  keyId: "key-1",
  agentId: "sales",
  readTools: ["a"],
  writeTools: [],
};

describe("existingBinding", () => {
  it("returns the stored binding of a binding_exists conflict", () => {
    const error = new ApiError(
      409,
      "conflict",
      JSON.stringify({
        error: "conflict",
        code: "binding_exists",
        binding: stored,
      }),
    );
    expect(existingBinding(error)).toEqual(stored);
  });

  it("ignores other conflicts and other errors", () => {
    expect(
      existingBinding(
        new ApiError(409, "x", JSON.stringify({ code: "agent_not_found" })),
      ),
    ).toBeNull();
    expect(
      existingBinding(
        new ApiError(400, "x", JSON.stringify({ code: "binding_exists" })),
      ),
    ).toBeNull();
    expect(existingBinding(new Error("x"))).toBeNull();
  });

  it("is null when the body names no binding or is not JSON", () => {
    expect(
      existingBinding(
        new ApiError(409, "x", JSON.stringify({ code: "binding_exists" })),
      ),
    ).toBeNull();
    expect(existingBinding(new ApiError(409, "x", "<html>"))).toBeNull();
  });
});
