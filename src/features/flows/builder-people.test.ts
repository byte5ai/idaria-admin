import { describe, expect, it } from "vitest";

import {
  type BuilderPersonSuggestion,
  type BuilderTemplateProposal,
  candidateNamed,
  hasQuestion,
  prefillWithPeople,
  questionTargets,
  sameName,
  slotPickKey,
  type TemplatePersonSuggestion,
} from "./builder-people";

const close = {
  principalRef: "h.quast@example.com",
  displayName: "Henrike Quast",
  channelType: "teams",
  similar: true as const,
};

const exact = {
  principalRef: "t.bauer@example.com",
  displayName: "Tilo Bauer",
  channelType: "teams",
};

const steps: BuilderPersonSuggestion[] = [
  {
    stepId: "remind",
    query: "Henrike Quasst",
    candidates: [close],
    partial: false,
  },
  {
    stepId: "notify",
    query: "Tilo Bauer",
    candidates: [exact],
    partial: false,
  },
];

const slots: TemplatePersonSuggestion[] = [
  {
    templateId: "pleo-receipts",
    slotKey: "escalation",
    query: "henrike quasst ",
    candidates: [close],
    partial: false,
  },
];

describe("questionTargets", () => {
  it("finds every step and slot with the asked name, case-insensitive", () => {
    const targets = questionTargets("Henrike Quasst", steps, slots);
    expect(targets.steps.map((entry) => entry.stepId)).toEqual(["remind"]);
    expect(targets.slots.map((entry) => entry.slotKey)).toEqual(["escalation"]);
  });
});

describe("candidateNamed", () => {
  it("returns the candidate behind an offered name", () => {
    const targets = questionTargets("Henrike Quasst", steps, slots);
    expect(candidateNamed("Henrike Quast", targets)).toEqual(close);
  });

  it("returns nothing for a name no lookup carries", () => {
    expect(candidateNamed("Nobody", { steps, slots })).toBeUndefined();
  });
});

describe("hasQuestion", () => {
  it("matches the question's name like the kernel", () => {
    const questions = [
      { query: "Henrike Quasst", similar: ["Henrike Quast"], text: "?" },
    ];
    expect(hasQuestion(" henrike quasst", questions)).toBe(true);
    expect(hasQuestion("Tilo Bauer", questions)).toBe(false);
  });
});

describe("prefillWithPeople", () => {
  const proposal: BuilderTemplateProposal = {
    templateId: "pleo-receipts",
    version: 2,
    reason: "Belege nachfordern",
    prefill: { agents: { bot: "belegbert" } },
    personNames: { escalation: "Henrike Quasst", backup: "Tilo Bauer" },
  };

  it("leaves people slots empty without a pick", () => {
    expect(prefillWithPeople(proposal, {})).toEqual(proposal.prefill);
  });

  it("adds only the picked people, by principal ref", () => {
    const picks = { [slotPickKey("pleo-receipts", "escalation")]: close };
    expect(prefillWithPeople(proposal, picks)).toEqual({
      agents: { bot: "belegbert" },
      people: { escalation: "h.quast@example.com" },
    });
  });

  it("ignores picks of another template", () => {
    const picks = { [slotPickKey("other", "escalation")]: close };
    expect(prefillWithPeople(proposal, picks)).toEqual(proposal.prefill);
  });
});

describe("sameName", () => {
  it("trims and ignores case", () => {
    expect(sameName(" Anna ", "anna")).toBe(true);
    expect(sameName("Anna", "Anne")).toBe(false);
  });
});
