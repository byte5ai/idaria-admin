import { describe, expect, it } from "vitest";

import { freeSlug, onlyFor, personalityFor, programsFor } from "./create-logic";

describe("freeSlug", () => {
  it("derives the slug and counts up when it is taken", () => {
    expect(freeSlug("Lea", [])).toBe("lea");
    expect(freeSlug("Lea", ["lea", "lea-2"])).toBe("lea-3");
  });

  it("never yields a reserved, empty or overlong slug", () => {
    expect(freeSlug("Onboarding", [])).toBe("onboarding-2");
    expect(freeSlug("李", [])).toBe("agent");
    const long = "a".repeat(64);
    expect(freeSlug(long, [long])).toBe(`${"a".repeat(62)}-2`);
  });
});

describe("onlyFor", () => {
  it("names the person the way the web chat does", () => {
    expect(onlyFor(" Anna@Co.com ")).toEqual({
      everyone: false,
      channels: null,
      principals: ["user:anna@co.com"],
    });
  });
});

describe("personalityFor", () => {
  it("keeps the template's character unless a tone is chosen", () => {
    const template = { axes: { directness: 80, humor: 90 } };
    expect(personalityFor("template", template)).toBe(template);
    expect(personalityFor("formal", template)?.axes).toEqual({
      directness: 80,
      humor: 10,
      formality: 85,
    });
  });
});

describe("programsFor", () => {
  const catalog = [
    { id: "de.byte5.tool.other", name: "Other", capability: true },
    { id: "de.byte5.integration.odoo", name: "Odoo", capability: true },
    { id: "de.byte5.channel.teams", name: "Teams", capability: false },
  ];

  it("puts what the area suggests first and omits what is not installed", () => {
    const programs = programsFor(catalog, "sales", null);
    expect(programs.map((item) => [item.name, item.recommended])).toEqual([
      ["Odoo", true],
      ["Other", false],
    ]);
  });

  it("keeps technical built-ins on demand, never an unknown plugin", () => {
    const programs = programsFor(
      [
        { id: "kernel:sandbox", name: "Code sandbox", capability: true },
        { id: "kernel:calendar", name: "Calendar", capability: true },
        { id: "acme.tool", name: "Acme", capability: true },
      ],
      null,
      null,
    );
    expect(programs.map((item) => item.further)).toEqual([true, false, false]);
  });

  it("recommends nothing without an area", () => {
    expect(
      programsFor(catalog, "other", null).some((item) => item.recommended),
    ).toBe(false);
  });
});
