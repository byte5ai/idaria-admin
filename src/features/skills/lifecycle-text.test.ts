import { describe, expect, it } from "vitest";

import type { AdminSkillDto } from "@/lib/core/admin-skills";

import {
  isKnownStatus,
  notPromotableReason,
  promotionTarget,
} from "./lifecycle-text";

describe("promotionTarget", () => {
  it("builds a team or organisation target from the trimmed id", () => {
    expect(promotionTarget("group", " team-1 ")).toEqual({
      kind: "group",
      groupRef: "team-1",
    });
    expect(promotionTarget("org", "org-9")).toEqual({
      kind: "org",
      orgId: "org-9",
    });
  });

  it("returns null for an empty id", () => {
    expect(promotionTarget("group", "   ")).toBeNull();
  });
});

describe("notPromotableReason", () => {
  it("tells unowned legacy skills from skills in the wrong status", () => {
    const skill = { owner_scope: null } as AdminSkillDto;
    expect(notPromotableReason(skill)).toBe("unowned");
    expect(notPromotableReason({ ...skill, owner_scope: "personal:u1" })).toBe(
      "status",
    );
  });
});

describe("isKnownStatus", () => {
  it("accepts the four lifecycle states only", () => {
    expect(isKnownStatus("published")).toBe(true);
    expect(isKnownStatus("quarantined")).toBe(false);
  });
});
