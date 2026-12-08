import { describe, expect, it } from "vitest";

import {
  allMessages,
  groupByPhase,
  isReportRun,
  mergeItems,
  personalDataRemoved,
  phaseState,
  readItemStatus,
  readPhases,
  readRunItems,
  readRunItemsPage,
  readStepDisplay,
  readStepResultHead,
  stepResultHeads,
  stepStates,
  UNPHASED,
} from "./run-model";

describe("graph display fields (ADR 0417)", () => {
  it("reads phases in order and resolves localized labels", () => {
    const phases = readPhases(
      {
        phases: [
          { id: "read", label: { en: "Read Pleo", de: "Pleo lesen" } },
          { id: "check", label: "Fristen prüfen", description: "48 h" },
          { id: "read", label: "duplicate" },
          { id: "", label: "no id" },
          { label: "no id either" },
        ],
      },
      "de",
    );
    expect(phases).toEqual([
      { id: "read", label: "Pleo lesen" },
      { id: "check", label: "Fristen prüfen", description: "48 h" },
    ]);
  });

  it("falls back to English for a locale the text lacks", () => {
    const [phase] = readPhases(
      { phases: [{ id: "a", label: { en: "Read" } }] },
      "fr",
    );
    expect(phase?.label).toBe("Read");
  });

  it("reads a step's label, description and phase", () => {
    expect(
      readStepDisplay(
        { label: { en: "Remind", de: "Erinnern" }, phase: "notify" },
        "de",
      ),
    ).toEqual({ label: "Erinnern", phase: "notify" });
    expect(readStepDisplay({ label: "  " }, "de")).toEqual({});
  });
});

describe("item status", () => {
  it("accepts only the kernel's closed English list", () => {
    expect(readItemStatus("reminded")).toBe("reminded");
    expect(readItemStatus("second_reminder")).toBe("second_reminder");
    expect(readItemStatus("zweite_erinnerung")).toBeNull();
    expect(readItemStatus("something_else")).toBeNull();
  });
});

describe("step results", () => {
  const body = {
    runId: "r1",
    steps: [
      {
        stepId: "remind",
        seq: 2,
        mode: "report",
        summary: [{ key: "reminded", label: "würde erinnern", value: 2 }],
        items: [
          {
            id: "exp_1",
            subject: "Lufthansa · 412,30 €",
            status: "reminded",
            person: { name: "Max Muster" },
            history: [{ at: "2026-12-05T10:00:00Z", status: "open" }],
          },
        ],
        messages: [
          {
            to: "Max Muster",
            channel: "teams",
            at: "2026-12-08T07:00:01Z",
            outcome: "would_deliver",
            itemIds: ["exp_1"],
          },
        ],
        personalDataRemovedAt: null,
      },
      {
        stepId: "read",
        seq: 1,
        summary: [
          { key: "open", label: "ohne Beleg", value: 3, tone: "warning" },
        ],
        items: [
          {
            id: "exp_1",
            subject: "Lufthansa · 412,30 €",
            status: "open",
            fields: [
              {
                key: "amount",
                label: "Betrag",
                value: "412,30 €",
                kind: "money",
              },
            ],
          },
          { id: "exp_2", subject: "Bahn", status: "open" },
          { subject: "no id" },
        ],
      },
    ],
  };

  it("sorts steps by run order and drops items without id", () => {
    const steps = readRunItems(body, "de");
    expect(steps.map((step) => step.stepId)).toEqual(["read", "remind"]);
    expect(steps[0]?.items).toHaveLength(2);
    expect(steps[0]?.summary[0]).toEqual({
      key: "open",
      label: "ohne Beleg",
      value: 3,
      tone: "warning",
    });
  });

  it("lets a later step's status win and keeps earlier fields", () => {
    const merged = mergeItems(readRunItems(body, "de"));
    expect(merged.map((item) => [item.id, item.status])).toEqual([
      ["exp_1", "reminded"],
      ["exp_2", "open"],
    ]);
    expect(merged[0]?.fields[0]?.value).toBe("412,30 €");
    expect(merged[0]?.stepId).toBe("remind");
  });

  it("knows a report run and reads message outcomes", () => {
    const steps = readRunItems(body, "de");
    expect(isReportRun(steps)).toBe(true);
    expect(steps[1]?.messages[0]?.outcome).toBe("would_deliver");
  });

  it("takes the newest execution's head per step", () => {
    const heads = stepResultHeads(
      [
        {
          stepId: "a",
          seq: 1,
          result: {
            summary: [{ key: "x", label: "x", value: 1 }],
            itemCount: 1,
            messageCount: 0,
          },
        },
        {
          stepId: "a",
          seq: 3,
          result: {
            summary: [{ key: "x", label: "x", value: 5 }],
            itemCount: 5,
            messageCount: 0,
          },
        },
        { stepId: "b", seq: 2 },
      ],
      "de",
    );
    expect(heads.get("a")?.summary[0]?.value).toBe(5);
    expect(heads.has("b")).toBe(false);
  });

  it("shows locale-map labels in the reader's locale, falling back to en", () => {
    const localizedBody = {
      steps: [
        {
          stepId: "read",
          seq: 1,
          summary: [
            {
              key: "reminded",
              label: { en: "would remind", de: "würde erinnern" },
              value: 2,
            },
            { key: "open", label: { en: "without receipt" }, value: 1 },
            { key: "broken", label: { de: "kaputt" }, value: 1 },
          ],
          items: [
            {
              id: "exp_1",
              subject: "Taxi",
              status: "open",
              fields: [
                {
                  key: "amount",
                  label: { en: "Amount", de: "Betrag" },
                  value: "12,00 €",
                },
              ],
              link: {
                label: { en: "Open in Pleo", de: "In Pleo öffnen" },
                url: "https://app.pleo.io/expenses/exp_1",
              },
            },
          ],
        },
      ],
    };
    const [en] = readRunItems(localizedBody, "en");
    const [de] = readRunItems(localizedBody, "de");
    expect(en?.summary.map((entry) => entry.label)).toEqual([
      "would remind",
      "without receipt",
    ]);
    // A map without `en` never comes from the kernel; read tolerantly, it shows
    // only where its locale is asked for.
    expect(de?.summary.map((entry) => entry.label)).toEqual([
      "würde erinnern",
      "without receipt",
      "kaputt",
    ]);
    expect(en?.items[0]?.fields[0]?.label).toBe("Amount");
    expect(de?.items[0]?.fields[0]?.label).toBe("Betrag");
    expect(en?.items[0]?.link?.label).toBe("Open in Pleo");
    expect(de?.items[0]?.link?.label).toBe("In Pleo öffnen");
    const head = readStepResultHead(
      {
        summary: localizedBody.steps[0]?.summary,
        itemCount: 1,
        messageCount: 0,
      },
      "de",
    );
    expect(head?.summary[0]?.label).toBe("würde erinnern");
  });

  it("reads unusable labels tolerantly", () => {
    const [step] = readRunItems(
      {
        steps: [
          {
            stepId: "read",
            seq: 1,
            summary: [
              { key: "a", label: { en: 5 }, value: 1 },
              { key: "b", label: { en: "open", de: "  " }, value: 1 },
              { key: "c", label: JSON.parse('{"__proto__":"x"}'), value: 1 },
            ],
            items: [
              {
                id: "exp_1",
                subject: "Taxi",
                status: "open",
                link: {
                  label: { de: "nur deutsch" },
                  url: "https://example.com/1",
                },
              },
            ],
          },
        ],
      },
      "de",
    );
    expect(step?.summary.map((entry) => entry.label)).toEqual(["open"]);
    expect(step?.items[0]?.link?.label).toBe("nur deutsch");
    const [en] = readRunItems(
      {
        steps: [
          {
            stepId: "read",
            seq: 1,
            summary: [],
            items: [
              {
                id: "exp_1",
                subject: "Taxi",
                status: "open",
                link: {
                  label: { de: "nur deutsch" },
                  url: "https://example.com/1",
                },
              },
            ],
          },
        ],
      },
      "en",
    );
    expect(en?.items[0]?.link?.label).toBe("https://example.com/1");
  });

  it("reports when personal data were removed", () => {
    const head = readStepResultHead(
      {
        summary: [],
        itemCount: 0,
        messageCount: 0,
        personalDataRemovedAt: "2027-03-08T07:00:00Z",
      },
      "de",
    );
    expect(personalDataRemoved([head ?? {}])).toBe("2027-03-08T07:00:00Z");
    expect(personalDataRemoved([{}])).toBeUndefined();
  });
});

describe("run states", () => {
  it("marks the failing step, skips the rest of an ended run", () => {
    const states = stepStates(
      { status: "failed", currentStepId: "remind" },
      [
        { stepId: "read", seq: 1, errorCode: null },
        { stepId: "remind", seq: 2, errorCode: "action_auth_required" },
      ],
      ["read", "remind", "escalate"],
    );
    expect(Object.fromEntries(states)).toEqual({
      read: "done",
      remind: "failed",
      escalate: "skipped",
    });
  });

  it("shows a recovered step and a current one in a live run", () => {
    const states = stepStates(
      { status: "running", currentStepId: "escalate" },
      [
        { stepId: "read", seq: 1, errorCode: null },
        { stepId: "remind", seq: 2, errorCode: "action_unreachable" },
      ],
      ["read", "remind", "escalate", "summary"],
    );
    expect(states.get("remind")).toBe("recovered");
    expect(states.get("escalate")).toBe("current");
    expect(states.get("summary")).toBe("pending");
  });

  it("gives a phase its most urgent state", () => {
    const states = new Map([
      ["a", "done" as const],
      ["b", "failed" as const],
      ["c", "skipped" as const],
    ]);
    expect(phaseState(["a", "b"], states)).toBe("failed");
    expect(phaseState(["a", "c"], states)).toBe("done");
    expect(phaseState(["c"], states)).toBe("skipped");
  });

  it("groups unknown phases last", () => {
    const groups = groupByPhase(
      [{ id: "1", phase: "read" }, { id: "2", phase: "ghost" }, { id: "3" }],
      [{ id: "read", label: "Read" }],
    );
    expect(groups.map((group) => [group.phaseId, group.steps.length])).toEqual([
      ["read", 1],
      [UNPHASED, 2],
    ]);
  });
});

describe("after the personal data is gone (ADR 0417)", () => {
  const removedAt = "2026-12-01T00:00:00Z";
  const body = {
    steps: [
      {
        stepId: "read",
        seq: 1,
        summary: [],
        items: [{ id: "1", subject: "Taxi", status: "open" }],
        messages: [],
        personalDataRemovedAt: removedAt,
      },
      {
        stepId: "remind",
        seq: 2,
        summary: [],
        items: [{ id: "1", subject: "Hotel", status: "reminded" }],
        messages: [
          { to: "", channel: "teams", at: removedAt, outcome: "sent" },
        ],
        personalDataRemovedAt: removedAt,
      },
    ],
  };

  it("does not merge items of different steps whose ids are counters now", () => {
    const merged = mergeItems(readRunItems(body, "de"));
    expect(merged.map((item) => item.subject)).toEqual(["Taxi", "Hotel"]);
  });

  it("keeps messages without a recipient", () => {
    const messages = allMessages(readRunItems(body, "de"));
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({ to: "", channel: "teams" });
  });
});

describe("readRunItemsPage", () => {
  it("pages by cursor only", () => {
    expect(
      readRunItemsPage({ steps: [], nextCursor: "c2" }, "de").next,
    ).toEqual({
      cursor: "c2",
    });
    expect(
      readRunItemsPage({ steps: [], offset: 0, limit: 200 }, "de").next,
    ).toBeNull();
  });
});
