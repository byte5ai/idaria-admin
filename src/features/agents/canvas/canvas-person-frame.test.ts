import { describe, expect, it } from "vitest";

import de from "../../../../messages/de/agent_org.json";
import en from "../../../../messages/en/agent_org.json";
import { personCardContent, personCardFrame } from "./canvas-person-frame";

describe("personCardFrame", () => {
  it("draws a draft with a dashed frame, selected or not", () => {
    expect(personCardFrame("draft", false)).toContain("border-dashed");
    expect(personCardFrame("draft", true)).toContain("border-dashed");
  });

  it("draws a real agent with a solid frame", () => {
    expect(personCardFrame("agent", false)).not.toContain("border-dashed");
    expect(personCardFrame("agent", true)).not.toContain("border-dashed");
  });

  it("keeps the light on the selected card for both", () => {
    expect(personCardFrame("agent", true)).toContain("bg-lit");
    expect(personCardFrame("draft", true)).toContain("bg-lit");
    expect(personCardFrame("draft", false)).not.toContain("bg-lit");
  });

  it("lets only a draft step back", () => {
    expect(personCardContent("draft")).not.toBe("");
    expect(personCardContent("agent")).toBe("");
  });
});

describe("a draft's accessible name", () => {
  it("says draft and keeps the card's own name", () => {
    expect(de.person.draft_label).toContain("Entwurf");
    expect(en.person.draft_label).toContain("Draft");
    for (const text of [de.person.draft_label, en.person.draft_label]) {
      expect(text).toContain("{label}");
    }
  });
});
