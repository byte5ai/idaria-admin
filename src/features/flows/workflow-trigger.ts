/**
 * Core ADR 0435 — the declared `workflow` trigger: a workflow starts when a
 * run of another workflow ends. The kernel checks everything again at
 * publish; the bounds here only keep the form from offering what it refuses.
 */
import { nextRowId } from "./condition";

export const WORKFLOW_OUTCOMES = ["completed", "failed"] as const;
export type WorkflowOutcome = (typeof WORKFLOW_OUTCOMES)[number];

/** `WORKFLOW_TRIGGER_MAX_SOURCES` in `@idaria/conductor-core`. */
export const MAX_SOURCE_WORKFLOWS = 10;
/** `WORKFLOW_TRIGGER_MAX_PASS` in `@idaria/conductor-core`. */
export const MAX_PASS_FIELDS = 10;
/** Agent-generated workflows start no other workflow. */
export const EPHEMERAL_PREFIX = "eph-";
/** Kinds a stored graph may still carry; a new version refuses them. */
export const REFUSED_TRIGGER_KINDS: readonly string[] = ["channel", "agent"];

const PASS_KEY = /^[A-Za-z_][A-Za-z0-9_]*$/;
const TRANSCRIPT_ROOTS: ReadonlySet<string> = new Set([
  "transcript",
  "transcriptText",
]);

export type PassRow = { id: string; key: string; path: string };

export type WorkflowTriggerDraft = {
  sources: string[];
  outcomes: WorkflowOutcome[];
  /** Predicate as JSON text; empty means always. */
  filter: string;
  pass: PassRow[];
};

export const EMPTY_WORKFLOW_TRIGGER: WorkflowTriggerDraft = {
  sources: [],
  outcomes: ["completed"],
  filter: "",
  pass: [],
};

/** Fields only a `workflow` trigger carries; dropped from every other kind. */
export const WORKFLOW_ONLY_FIELDS = [
  "sourceWorkflows",
  "outcomes",
  "pass",
] as const;

const isOutcome = (value: unknown): value is WorkflowOutcome =>
  (WORKFLOW_OUTCOMES as readonly unknown[]).includes(value);

/** The editable fields of a stored `workflow` trigger. */
export function hydrateWorkflowTrigger(
  raw: Record<string, unknown>,
): WorkflowTriggerDraft {
  if (raw["kind"] !== "workflow") return EMPTY_WORKFLOW_TRIGGER;
  const sources = Array.isArray(raw["sourceWorkflows"])
    ? raw["sourceWorkflows"].filter(
        (item): item is string => typeof item === "string",
      )
    : [];
  const outcomes = Array.isArray(raw["outcomes"])
    ? raw["outcomes"].filter(isOutcome)
    : [];
  const filter =
    raw["filter"] !== undefined && raw["filter"] !== null
      ? JSON.stringify(raw["filter"])
      : "";
  const pass =
    typeof raw["pass"] === "object" &&
    raw["pass"] !== null &&
    !Array.isArray(raw["pass"])
      ? Object.entries(raw["pass"] as Record<string, unknown>).map(
          ([key, path]) => ({
            id: nextRowId(),
            key,
            path: typeof path === "string" ? path : "",
          }),
        )
      : [];
  return {
    sources,
    outcomes: outcomes.length > 0 ? outcomes : ["completed"],
    filter,
    pass,
  };
}

/**
 * The `workflow` fields as the kernel reads them. `parseFilter` turns the
 * filter text into JSON and throws when it does not parse.
 */
export function serializeWorkflowTrigger(
  draft: WorkflowTriggerDraft,
  parseFilter: (text: string) => unknown,
): Record<string, unknown> {
  const sources = [
    ...new Set(draft.sources.map((slug) => slug.trim()).filter(Boolean)),
  ];
  const outcomes = WORKFLOW_OUTCOMES.filter((item) =>
    draft.outcomes.includes(item),
  );
  const fields: Record<string, unknown> = {
    sourceWorkflows: sources,
    outcomes: outcomes.length > 0 ? outcomes : ["completed"],
  };
  if (draft.filter.trim()) fields["filter"] = parseFilter(draft.filter);
  const pass = draft.pass.filter((row) => row.key.trim() || row.path.trim());
  if (pass.length > 0) {
    fields["pass"] = Object.fromEntries(
      pass.map((row) => [row.key.trim(), row.path.trim()]),
    );
  }
  return fields;
}

export type PassProblem =
  "key" | "path_empty" | "prefix" | "transcript" | "duplicate";

/** What the kernel will refuse about one `pass` row, before it is asked. */
export function passRowProblem(
  row: PassRow,
  rows: readonly PassRow[],
): PassProblem | null {
  const key = row.key.trim();
  const path = row.path.trim();
  if (!key && !path) return null;
  if (!PASS_KEY.test(key) || key === "__proto__") return "key";
  if (!path) return "path_empty";
  // The kernel reads a pass path inside the ending run's context (`ctx.<path>`).
  if (/^(ctx|stepResult)\./.test(path)) return "prefix";
  if (TRANSCRIPT_ROOTS.has(path.split(".")[0] ?? "")) return "transcript";
  const same = rows.filter((other) => other.key.trim() === key);
  if (same.length > 1 && same[0] !== row) return "duplicate";
  return null;
}

/** True while a row would be refused or silently lost on publish. */
export function hasPassProblems(rows: readonly PassRow[]): boolean {
  return rows.some((row) => passRowProblem(row, rows) !== null);
}

/** Workflows a trigger may follow: library workflows other than this one. */
export function sourceCandidates(
  workflows: readonly { slug: string; name: string }[],
  ownSlug: string,
  chosen: readonly string[],
): { slug: string; name: string }[] {
  return workflows.filter(
    (workflow) =>
      workflow.slug !== ownSlug &&
      !workflow.slug.toLowerCase().startsWith(EPHEMERAL_PREFIX) &&
      !chosen.includes(workflow.slug),
  );
}

/** `triggerSource` of a follow-up run (ADR 0435), or null for any other run. */
export type WorkflowTriggerSource = {
  sourceRunId: string;
  sourceWorkflowSlug: string;
  outcome: WorkflowOutcome | null;
  depth: number | null;
};

export function readWorkflowTriggerSource(
  triggerKind: string,
  value: unknown,
): WorkflowTriggerSource | null {
  if (triggerKind !== "workflow") return null;
  if (typeof value !== "object" || value === null) return null;
  const source = value as Record<string, unknown>;
  const runId = source["sourceRunId"];
  const slug = source["sourceWorkflowSlug"];
  if (typeof runId !== "string" || !runId) return null;
  if (typeof slug !== "string" || !slug) return null;
  const depth = source["depth"];
  return {
    sourceRunId: runId,
    sourceWorkflowSlug: slug,
    outcome: isOutcome(source["outcome"]) ? source["outcome"] : null,
    depth: typeof depth === "number" && Number.isFinite(depth) ? depth : null,
  };
}

/** True when a graph declares a `workflow` trigger that follows `slug`. */
export function followsWorkflow(graph: unknown, slug: string): boolean {
  const triggers = (graph as { triggers?: unknown } | null)?.triggers;
  if (!Array.isArray(triggers)) return false;
  return triggers.some((trigger) => {
    if (typeof trigger !== "object" || trigger === null) return false;
    const item = trigger as Record<string, unknown>;
    return (
      item["kind"] === "workflow" &&
      Array.isArray(item["sourceWorkflows"]) &&
      item["sourceWorkflows"].includes(slug)
    );
  });
}

/** Where a run opens: the designer of its workflow with the run laid over. */
export function runHref(slug: string, runId: string): string {
  return `/flows/workflows/${encodeURIComponent(slug)}?run=${encodeURIComponent(runId)}`;
}
