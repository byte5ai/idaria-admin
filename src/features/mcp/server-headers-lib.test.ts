import { describe, expect, it } from "vitest";

import {
  headersToSave,
  isHeaderErrorCode,
  rowsFromHeaders,
} from "./server-headers-lib";

describe("rowsFromHeaders", () => {
  it("never carries a secret value and marks a stored one", () => {
    const rows = rowsFromHeaders([
      { name: "x-api-key", secret: true, value: null, secretSet: true },
      { name: "x-tenant", secret: false, value: "acme" },
      { name: "x-new", secret: true, value: null },
    ]);
    expect(rows.map((row) => row.value)).toEqual(["", "acme", ""]);
    expect(rows.map((row) => row.stored)).toEqual([true, false, false]);
  });
});

describe("headersToSave", () => {
  it("keeps a stored secret by omitting its value", () => {
    expect(
      headersToSave([
        { id: 0, name: " x-api-key ", secret: true, value: "", stored: true },
      ]),
    ).toEqual([{ name: "x-api-key", secret: true }]);
  });

  it("sends a new secret and a plain value", () => {
    expect(
      headersToSave([
        { id: 0, name: "a", secret: true, value: "s3", stored: false },
        { id: 1, name: "b", secret: false, value: "", stored: false },
      ]),
    ).toEqual([
      { name: "a", secret: true, value: "s3" },
      { name: "b", secret: false, value: "" },
    ]);
  });

  it("drops rows without a name", () => {
    expect(
      headersToSave([
        { id: 0, name: "  ", secret: false, value: "x", stored: false },
      ]),
    ).toEqual([]);
  });
});

describe("isHeaderErrorCode", () => {
  it("knows the kernel's codes only", () => {
    expect(isHeaderErrorCode("header_name_reserved")).toBe(true);
    expect(isHeaderErrorCode("nope")).toBe(false);
    expect(isHeaderErrorCode(null)).toBe(false);
  });
});
