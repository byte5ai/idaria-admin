import { describe, expect, it } from "vitest";

import type { OperatorAgentDto } from "@/lib/core/agents";
import type { OperatorArchetypeDto } from "@/lib/core/archetypes";

import { archetypeSections, standardAgents } from "./archetype-sections";

const agent = (slug: string, archetype?: string) =>
  ({ id: slug, slug, archetype }) as unknown as OperatorAgentDto;

const archetype = (id: string, builtIn = false) =>
  ({ id, built_in: builtIn }) as unknown as OperatorArchetypeDto;

describe("archetypeSections", () => {
  it("shows the facilitator first when the middleware does not report archetypes", () => {
    const sections = archetypeSections(
      [agent("a"), agent("b", "scribe")],
      null,
    );
    expect(sections.map((entry) => entry.id)).toEqual([
      "facilitator",
      "scribe",
    ]);
    expect(sections[1]?.archetype).toBeUndefined();
  });

  it("lists registered archetypes without the built-in standard", () => {
    const sections = archetypeSections(
      [agent("f", "facilitator"), agent("s")],
      [
        archetype("standard", true),
        archetype("zeta"),
        archetype("facilitator"),
      ],
    );
    expect(sections.map((entry) => entry.id)).toEqual(["facilitator", "zeta"]);
    expect(sections[0]?.agents.map((entry) => entry.slug)).toEqual(["f"]);
  });

  it("keeps an archetype nobody delivers while agents of it exist", () => {
    const sections = archetypeSections([agent("o", "orphan")], []);
    expect(sections).toEqual([
      { id: "orphan", archetype: undefined, agents: [agent("o", "orphan")] },
    ]);
  });
});

describe("standardAgents", () => {
  it("drops every other archetype", () => {
    expect(
      standardAgents([
        agent("a"),
        agent("b", "standard"),
        agent("c", "facilitator"),
      ]).map((entry) => entry.slug),
    ).toEqual(["a", "b"]);
  });
});
