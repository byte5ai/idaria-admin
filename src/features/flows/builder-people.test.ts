import { describe, expect, it } from "vitest";

import {
  type BuilderPersonSuggestion,
  type BuilderTemplateProposal,
  currentSlotPick,
  hasQuestion,
  hasTargets,
  prefillWithPeople,
  questionChoices,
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

describe("questionChoices", () => {
  const question = {
    query: "Henrike Quasst",
    similar: ["Henrike Quast"],
    text: "?",
  };

  it("offers the candidates the question names", () => {
    const targets = questionTargets("Henrike Quasst", steps, slots);
    expect(questionChoices(question, targets)).toEqual([close]);
  });

  it("offers two people with the same name both, once each", () => {
    const twin = { ...close, principalRef: "h.quast2@example.com", hint: "IT" };
    const targets = {
      steps: [{ ...steps[0]!, candidates: [close, twin] }],
      slots: [{ ...slots[0]!, candidates: [twin, close] }],
    };
    expect(questionChoices(question, targets)).toEqual([close, twin]);
  });

  it("offers nobody the question does not name", () => {
    expect(
      questionChoices(question, { steps: [steps[1]!], slots: [] }),
    ).toEqual([]);
  });
});

describe("hasTargets", () => {
  it("is false for a question no step or slot carries", () => {
    expect(hasTargets(questionTargets("Someone Else", steps, slots))).toBe(
      false,
    );
    expect(hasTargets(questionTargets("Tilo Bauer", steps, slots))).toBe(true);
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
    const picks = {
      [slotPickKey("pleo-receipts", "escalation")]: {
        candidate: close,
        query: "Henrike Quasst",
      },
    };
    expect(prefillWithPeople(proposal, picks)).toEqual({
      agents: { bot: "belegbert" },
      people: { escalation: "h.quast@example.com" },
    });
  });

  it("ignores picks of another template", () => {
    const picks = {
      [slotPickKey("other", "escalation")]: {
        candidate: close,
        query: "Henrike Quasst",
      },
    };
    expect(prefillWithPeople(proposal, picks)).toEqual(proposal.prefill);
  });
});

describe("currentSlotPick", () => {
  const proposal: BuilderTemplateProposal = {
    templateId: "pleo-receipts",
    version: 2,
    reason: "",
    prefill: {},
    personNames: { escalation: "Henrike Quast" },
  };
  const key = slotPickKey("pleo-receipts", "escalation");

  it("keeps a pick while the proposal names the same person", () => {
    const pick = { candidate: close, query: "henrike quast" };
    expect(currentSlotPick(proposal, "escalation", { [key]: pick })).toBe(pick);
  });

  it("drops a pick once a later turn names someone else", () => {
    const pick = { candidate: close, query: "Henrike Quasst" };
    expect(
      currentSlotPick(
        { ...proposal, personNames: { escalation: "Tilo Bauer" } },
        "escalation",
        { [key]: pick },
      ),
    ).toBeUndefined();
    expect(
      prefillWithPeople(
        { ...proposal, personNames: { escalation: "Tilo Bauer" } },
        { [key]: pick },
      ),
    ).toEqual({});
  });
});

describe("sameName", () => {
  it("trims and ignores case", () => {
    expect(sameName(" Anna ", "anna")).toBe(true);
    expect(sameName("Anna", "Anne")).toBe(false);
  });
});
