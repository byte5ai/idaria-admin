import { describe, expect, it } from "vitest";

import { queryString } from "./legacy-redirect";

describe("queryString", () => {
  it("is empty without parameters", () => {
    expect(queryString({})).toBe("");
  });

  it("keeps every key, encoded", () => {
    expect(
      queryString({ connected: "error", reason: "access denied & more" }),
    ).toBe("?connected=error&reason=access+denied+%26+more");
  });

  it("keeps repeated values and drops undefined ones", () => {
    expect(queryString({ tag: ["a", "b"], gone: undefined })).toBe(
      "?tag=a&tag=b",
    );
  });
});
