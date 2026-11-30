import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/core/api";

import { ownerlessErrorKey } from "./ownerless-errors";

describe("ownerlessErrorKey", () => {
  it("maps the server refusals", () => {
    expect(ownerlessErrorKey(new ApiError(409, "x", ""))).toBe(
      "ownerless.error_has_owners",
    );
    expect(ownerlessErrorKey(new ApiError(404, "x", ""))).toBe(
      "ownerless.error_not_found",
    );
    expect(ownerlessErrorKey(new ApiError(403, "x", ""))).toBe(
      "ownerless.error_forbidden",
    );
    expect(ownerlessErrorKey(new Error("boom"))).toBe(
      "ownerless.error_generic",
    );
  });
});
