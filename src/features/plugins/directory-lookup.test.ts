import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/core/api";

import {
  idsToRead,
  lookupOfError,
  type PersonLookup,
} from "./directory-lookup";

describe("lookupOfError", () => {
  it("calls only a 404 gone", () => {
    expect(lookupOfError(new ApiError(404, "x", ""))).toEqual({ kind: "gone" });
    expect(lookupOfError(new ApiError(503, "x", ""))).toEqual({
      kind: "failed",
    });
    expect(lookupOfError(new ApiError(401, "x", ""))).toEqual({
      kind: "failed",
    });
    expect(lookupOfError(new TypeError("network"))).toEqual({
      kind: "failed",
    });
  });
});

describe("idsToRead", () => {
  it("reads unknown and failed ids again, never named or gone ones", () => {
    const known = new Map<string, PersonLookup>([
      ["a", { kind: "named", name: "A", mail: null }],
      ["b", { kind: "gone" }],
      ["c", { kind: "failed" }],
    ]);
    expect(idsToRead(["a", "b", "c", "d"], known)).toEqual(["c", "d"]);
  });
});
