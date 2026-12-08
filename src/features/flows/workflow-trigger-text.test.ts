/** ADR 0435 — the publish codes of the workflow trigger in plain words. */
import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import de from "../../../messages/de/workflows.json";
import en from "../../../messages/en/workflows.json";
import { workflowTriggerText } from "./workflow-trigger-text";

type Translate = (key: string, values?: Record<string, string>) => string;

const translator = (messages: unknown): Translate =>
  createTranslator({
    locale: "de",
    messages: { workflows: messages as typeof de },
    namespace: "workflows",
  }) as unknown as Translate;

const t = translator(de);

/** Messages exactly as the kernel writes them (conductor-core, origin/main). */
const KERNEL: readonly [string, string, readonly string[]][] = [
  [
    "unsupported_trigger_kind",
    "trigger 'tr' has kind 'channel', which never starts a run and is not accepted in a new version: use an 'event' trigger on the channel's event (for example 'teams.message.posted')",
    ["tr", "channel", "teams.message.posted"],
  ],
  [
    "unsupported_trigger_kind",
    "trigger 'tr' has kind 'agent', which never starts a run and is not accepted in a new version: agents start curated ephemeral patterns only; use 'manual', 'event', 'cron' or 'workflow'",
    ["tr", "agent", "Workflow"],
  ],
  [
    "unknown_workflow_ref",
    "workflow trigger 'tr' names workflow 'invoice-intake', which does not exist",
    ["tr", "invoice-intake"],
  ],
  [
    "workflow_trigger_cycle",
    "workflow triggers would form a cycle: a → b → a",
    ["a → b → a"],
  ],
  [
    "workflow_trigger_chain_long",
    "the chain a → b → c → d → e has 4 follow-ups; only 3 start after a first run, the rest start only on their own",
    ["a → b → c → d → e", "4", "3"],
  ],
  [
    "human_response_schema_invalid",
    "human step 'approve': responseSchema is not a valid JSON Schema (type must be a string)",
    ["approve", "type must be a string"],
  ],
  [
    "invalid_workflow_trigger",
    "workflow trigger 'tr' needs sourceWorkflows (1 to 10 workflow slugs)",
    ["tr"],
  ],
  [
    "invalid_workflow_trigger",
    "workflow trigger 'tr' names 11 sourceWorkflows; at most 10 are allowed",
    ["11", "10"],
  ],
  [
    "invalid_workflow_trigger",
    "workflow trigger 'tr' names 'eph-x': agent-generated (ephemeral) workflows start no other workflow",
    ["eph-x"],
  ],
  [
    "invalid_workflow_trigger",
    "workflow trigger 'tr' names the workflow itself ('reminder'); a workflow cannot follow its own runs",
    ["reminder"],
  ],
  [
    "invalid_workflow_trigger",
    "workflow trigger 'tr' has outcomes [\"cancelled\"]; use a non-empty subset of 'completed', 'failed' (a cancelled run starts nothing)",
    ["abgeschlossen"],
  ],
  [
    "invalid_workflow_trigger",
    "workflow trigger 'tr' has pass key 'a.b'; a key is a plain name (letters, digits, '_', not starting with a digit)",
    ["a.b"],
  ],
  [
    "invalid_workflow_trigger",
    "workflow trigger 'tr' passes 'transcriptText' as 'text': the agent transcript never crosses into another workflow",
    ["transcriptText", "text"],
  ],
  [
    "invalid_workflow_trigger",
    "workflow trigger 'tr' passes 'steps.ask.output' as 'answer', which is the output of an agent step of 'intake': an agent's answer does not cross into another workflow (pass ids, status or action/human results instead)",
    ["steps.ask.output", "answer", "intake"],
  ],
  [
    "invalid_workflow_trigger",
    "cron trigger 'tr' carries 'pass', which only a workflow trigger can use",
    ["cron", "pass"],
  ],
  [
    "invalid_workflow_trigger",
    "workflow trigger 'tr' carries 'cron', which a workflow trigger cannot use",
    ["cron"],
  ],
];

describe("workflowTriggerText", () => {
  it.each(KERNEL)("reads %s: %s", (code, message, parts) => {
    const text = workflowTriggerText({ code, message }, t);
    expect(text).not.toBeNull();
    for (const part of parts) expect(text).toContain(part);
  });

  it("has an English text for every shape", () => {
    const english = translator(en);
    for (const [code, message] of KERNEL) {
      expect(workflowTriggerText({ code, message }, english)).not.toBeNull();
    }
  });

  it("keeps the kernel's text for a shape it does not know", () => {
    expect(
      workflowTriggerText(
        { code: "invalid_workflow_trigger", message: "something new" },
        t,
      ),
    ).toBeNull();
    expect(
      workflowTriggerText({ code: "unknown_event_ref", message: "x" }, t),
    ).toBeNull();
  });
});
