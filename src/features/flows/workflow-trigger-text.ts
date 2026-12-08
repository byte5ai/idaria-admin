/**
 * Core ADR 0435 and #2659 — the publish codes of the `workflow` trigger and
 * of a human step's response schema in plain words. Values are read from the
 * kernel message; a message in another shape keeps the kernel's own text.
 */
import type { CodedMessage } from "./api";

type Translate = (key: string, values?: Record<string, string>) => string;

type Pattern = {
  re: RegExp;
  key: string;
  names: readonly string[];
};

const TRIGGER = "workflow trigger '([^']+)'";

/** `invalid_workflow_trigger`: one sentence per kernel message shape. */
const INVALID: readonly Pattern[] = [
  {
    re: new RegExp(`^${TRIGGER} needs sourceWorkflows`),
    key: "sources_missing",
    names: ["trigger"],
  },
  {
    re: new RegExp(`^${TRIGGER} names (\\d+) sourceWorkflows; at most (\\d+)`),
    key: "sources_too_many",
    names: ["trigger", "count", "max"],
  },
  {
    re: new RegExp(`^${TRIGGER} has an empty or padded sourceWorkflows entry`),
    key: "source_empty",
    names: ["trigger"],
  },
  {
    re: new RegExp(`^${TRIGGER} names '([^']+)': sourceWorkflows take exact`),
    key: "source_pattern",
    names: ["trigger", "slug"],
  },
  {
    re: new RegExp(`^${TRIGGER} names '([^']+)' twice`),
    key: "source_twice",
    names: ["trigger", "slug"],
  },
  {
    re: new RegExp(`^${TRIGGER} names '([^']+)': agent-generated`),
    key: "source_ephemeral",
    names: ["trigger", "slug"],
  },
  {
    re: new RegExp(`^${TRIGGER} names the workflow itself \\('([^']+)'\\)`),
    key: "source_self",
    names: ["trigger", "slug"],
  },
  {
    re: new RegExp(`^${TRIGGER} has outcomes `),
    key: "outcomes",
    names: ["trigger"],
  },
  {
    re: new RegExp(`^${TRIGGER} passes (\\d+) fields; at most (\\d+)`),
    key: "pass_too_many",
    names: ["trigger", "count", "max"],
  },
  {
    re: new RegExp(`^${TRIGGER} has an empty pass key or path`),
    key: "pass_empty",
    names: ["trigger"],
  },
  {
    re: new RegExp(`^${TRIGGER} has pass key '([^']*)'`),
    key: "pass_key",
    names: ["trigger", "key"],
  },
  {
    re: new RegExp(
      `^${TRIGGER} passes '([^']+)' as '([^']+)': the agent transcript`,
    ),
    key: "pass_transcript",
    names: ["trigger", "path", "key"],
  },
  {
    re: new RegExp(
      `^${TRIGGER} passes '([^']+)' as '([^']+)', which is the output of an agent step of '([^']+)'`,
    ),
    key: "pass_agent_output",
    names: ["trigger", "path", "key", "slug"],
  },
  {
    re: new RegExp(
      `^${TRIGGER} carries '([^']+)', which a workflow trigger cannot`,
    ),
    key: "field_not_on_workflow",
    names: ["trigger", "field"],
  },
  {
    re: /^(\S+) trigger '([^']+)' carries '([^']+)', which only a workflow trigger/,
    key: "field_only_workflow",
    names: ["kind", "trigger", "field"],
  },
];

function fromPattern(
  patterns: readonly Pattern[],
  prefix: string,
  message: string,
  t: Translate,
): string | null {
  for (const pattern of patterns) {
    const match = pattern.re.exec(message);
    if (!match) continue;
    const values = Object.fromEntries(
      pattern.names.map((name, index) => [name, match[index + 1] ?? ""]),
    );
    return t(`${prefix}.${pattern.key}`, values);
  }
  return null;
}

const SINGLE: Readonly<Record<string, readonly Pattern[]>> = {
  unsupported_trigger_kind: [
    {
      re: /^trigger '([^']+)' has kind '(channel)'/,
      key: "unsupported_trigger_kind_channel",
      names: ["trigger", "kind"],
    },
    {
      re: /^trigger '([^']+)' has kind '([^']+)'/,
      key: "unsupported_trigger_kind_agent",
      names: ["trigger", "kind"],
    },
  ],
  unknown_workflow_ref: [
    {
      re: new RegExp(`^${TRIGGER} names workflow '([^']+)'`),
      key: "unknown_workflow_ref",
      names: ["trigger", "slug"],
    },
  ],
  workflow_trigger_cycle: [
    {
      re: /cycle: (.+)$/,
      key: "workflow_trigger_cycle",
      names: ["chain"],
    },
  ],
  workflow_trigger_chain_long: [
    {
      re: /^the chain (.+) has (\d+) follow-ups; only (\d+) start/,
      key: "workflow_trigger_chain_long",
      names: ["chain", "count", "max"],
    },
  ],
  human_response_schema_invalid: [
    {
      re: /^human step '([^']+)': responseSchema is not a valid JSON Schema \((.*)\)$/,
      key: "human_response_schema_invalid",
      names: ["step", "problem"],
    },
  ],
};

export function workflowTriggerText(
  item: CodedMessage,
  t: Translate,
): string | null {
  const { code, message } = item;
  if (code === "invalid_workflow_trigger") {
    return fromPattern(
      INVALID,
      "validation_code.invalid_workflow_trigger",
      message,
      t,
    );
  }
  const patterns = SINGLE[code];
  return patterns ? fromPattern(patterns, "validation_code", message, t) : null;
}
