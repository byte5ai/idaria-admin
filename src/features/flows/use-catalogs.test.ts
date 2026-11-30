import { describe, expect, it } from "vitest";

import { stepAgents } from "./use-catalogs";

const CATALOG = [
  { slug: "support", name: "Support" },
  { slug: "moderator", name: "Moderator" },
  { slug: "", name: "broken" },
];

describe("stepAgents", () => {
  it("drops facilitators and entries without slug", () => {
    expect(
      stepAgents(CATALOG, [
        { slug: "support" },
        { slug: "moderator", archetype: "facilitator" },
      ]).map((agent) => agent.slug),
    ).toEqual(["support"]);
  });
  it("keeps every agent when the operator list is missing", () => {
    expect(stepAgents(CATALOG, undefined).map((agent) => agent.slug)).toEqual([
      "support",
      "moderator",
    ]);
  });
});
