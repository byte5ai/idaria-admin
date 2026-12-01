import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/core/api";

import {
  defaultEntryRefusalOf,
  entryPerson,
  isInstanceEntry,
  sortDefaultEntries,
  toUserPrincipal,
} from "./default-agents";

describe("toUserPrincipal", () => {
  it("prefixes a bare address and keeps a prefixed one", () => {
    expect(toUserPrincipal(" anna@example.com ")).toBe("user:anna@example.com");
    expect(toUserPrincipal("USER:anna@example.com")).toBe(
      "user:anna@example.com",
    );
  });
  it("reads an empty field as everyone", () => {
    expect(toUserPrincipal("   ")).toBeNull();
  });
});

describe("sortDefaultEntries", () => {
  it("puts the most specific row first and the instance row last", () => {
    const rows = [
      { id: "i", principal: null, channel_type: null },
      { id: "c", principal: null, channel_type: "teams" },
      { id: "uc", principal: "user:a", channel_type: "teams" },
      { id: "u", principal: "user:a", channel_type: null },
    ];
    expect(sortDefaultEntries(rows).map((row) => row.id)).toEqual([
      "uc",
      "u",
      "c",
      "i",
    ]);
    expect(isInstanceEntry(rows[0]!)).toBe(true);
    expect(entryPerson(rows[2]!)).toBe("a");
  });
});

describe("defaultEntryRefusalOf", () => {
  it("names a known refusal and ignores the rest", () => {
    const refusal = (error: string) =>
      new ApiError(409, "x", JSON.stringify({ error }));
    expect(defaultEntryRefusalOf(refusal("agent_disabled"))).toBe(
      "agent_disabled",
    );
    // ADR-0365 — an agent with grants cannot become the instance default.
    expect(defaultEntryRefusalOf(refusal("default_agent_base_only"))).toBe(
      "default_agent_base_only",
    );
    expect(defaultEntryRefusalOf(refusal("something_else"))).toBeNull();
    expect(defaultEntryRefusalOf(new Error("x"))).toBeNull();
  });
});
