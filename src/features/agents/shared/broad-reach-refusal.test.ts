import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/core/api";

import { broadReachRefusalOf } from "./broad-reach-refusal";

const refusal = (body: Record<string, unknown>) =>
  new ApiError(
    409,
    "PUT failed: 409",
    JSON.stringify({ error: "broad_reach_confirmation_required", ...body }),
  );

describe("broadReachRefusalOf", () => {
  it("tells a default-agent designation from a grant", () => {
    expect(
      broadReachRefusalOf(refusal({ change: "default_agent", slug: "mira" }))
        ?.change,
    ).toBe("default_agent");
    expect(
      broadReachRefusalOf(refusal({ change: "grant", slug: "mira" }))?.change,
    ).toBe("grant");
    expect(broadReachRefusalOf(refusal({ slug: "mira" }))?.change).toBe(
      "grant",
    );
  });

  it("reads the reach", () => {
    expect(
      broadReachRefusalOf(
        refusal({
          slug: "mira",
          reach: {
            connected_systems: 2,
            systems: [{ name: "Odoo" }, { name: "Jira" }, { other: 1 }],
          },
        }),
      ),
    ).toEqual({
      slug: "mira",
      change: "grant",
      connectedSystems: 2,
      systems: ["Odoo", "Jira"],
    });
  });

  it("ignores every other error", () => {
    expect(
      broadReachRefusalOf(
        new ApiError(409, "x", JSON.stringify({ error: "config_validation" })),
      ),
    ).toBeNull();
    expect(broadReachRefusalOf(new Error("boom"))).toBeNull();
  });
});
