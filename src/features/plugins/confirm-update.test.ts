import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/core/api";

import {
  confirmUpdateCode,
  toolsFromActivationDetail,
  waitingUpdate,
} from "./confirm-update";

describe("confirm a dropped conductor_only flag (ADR-0423)", () => {
  it("reads the tools from the kernel's activation message", () => {
    expect(
      toolsFromActivationDetail(
        "'pleo' is not started — this version no longer runs pleo.submit, pleo.list only as workflow steps; confirm the update (POST /installed/:id/confirm-update) (ADR-0423)",
      ),
    ).toEqual(["pleo.submit", "pleo.list"]);
    expect(toolsFromActivationDetail("something else")).toEqual([]);
    expect(toolsFromActivationDetail(null)).toEqual([]);
  });

  it("reads the waiting version of a version mismatch", () => {
    const error = new ApiError(
      409,
      "POST failed",
      JSON.stringify({
        code: "runtime.version_mismatch",
        details: { to_version: "1.2.0", conductor_only_removed: ["a.b"] },
      }),
    );
    expect(waitingUpdate(error)).toEqual({
      toVersion: "1.2.0",
      tools: ["a.b"],
    });
    expect(confirmUpdateCode(error)).toBe("runtime.version_mismatch");
  });

  it("ignores other errors", () => {
    const error = new ApiError(500, "x", JSON.stringify({ code: "other" }));
    expect(waitingUpdate(error)).toBeNull();
    expect(confirmUpdateCode(error)).toBeNull();
  });
});
