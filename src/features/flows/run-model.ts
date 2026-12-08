/**
 * ADR 0417 — how a workflow shows what it does: phases and labels on the graph,
 * typed step results (summary, items, messages) in the run. Every field is
 * optional and read tolerantly: an older kernel or a step without them shows
 * the plain trace as before.
 */
import type { ConductorRun, ConductorRunStep } from "@/lib/core/api";

/** ADR 0417 — a string, or `{ en, de?, … }` resolved per locale. */
function localized(value: unknown, locale: string): string | undefined {
  if (typeof value === "string") return value.trim() ? value : undefined;
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  const map = value as Record<string, unknown>;
  const own = map[locale];
  if (typeof own === "string" && own.trim()) return own;
  const en = map["en"];
  return typeof en === "string" && en.trim() ? en : undefined;
}

export type GraphPhase = { id: string; label: string; description?: string };

export type StepDisplay = {
  label?: string;
  description?: string;
  phase?: string;
};

export type SummaryTone = "success" | "warning" | "danger" | "neutral";

export type SummaryEntry = {
  key: string;
  label: string;
  value: number;
  tone: SummaryTone;
};

export const ITEM_STATUSES = [
  "open",
  "reminded",
  "second_reminder",
  "escalated",
  "resolved",
  "unreachable",
  "no_receipt",
] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

/** The kernel draft named the statuses in German; both spellings read the same. */
const STATUS_ALIASES: Record<string, ItemStatus> = {
  offen: "open",
  erinnert: "reminded",
  zweite_erinnerung: "second_reminder",
  eskaliert: "escalated",
  erledigt: "resolved",
  nicht_erreichbar: "unreachable",
  kein_beleg: "no_receipt",
};

export function readItemStatus(value: unknown): ItemStatus | null {
  if (typeof value !== "string") return null;
  return (
    ITEM_STATUSES.find((status) => status === value) ??
    STATUS_ALIASES[value] ??
    null
  );
}

export type ItemField = {
  key: string;
  label: string;
  value: string;
  kind: "date" | "money" | "text";
};

export type ItemHistoryEntry = {
  at: string;
  status: ItemStatus | null;
  text?: string;
};

export type RunItem = {
  id: string;
  /** Empty once the personal data were removed after the retention period. */
  subject: string;
  person?: { name?: string; email?: string };
  fields: ItemField[];
  /** Null for a status this build does not know; `statusRaw` keeps it. */
  status: ItemStatus | null;
  statusRaw: string;
  statusAt?: string;
  /** lower_snake cause, required for `unreachable`. */
  reason?: string;
  history: ItemHistoryEntry[];
  link?: { label: string; url: string };
  /** The step that reported the item last. */
  stepId: string;
};

/** ADR 0420 outcomes; `would_deliver` is the report mode's answer. */
export const MESSAGE_OUTCOMES = [
  "delivered",
  "would_deliver",
  "deferred",
  "refused",
  "unreachable",
] as const;
export type MessageOutcome = (typeof MESSAGE_OUTCOMES)[number];

export type RunMessage = {
  id?: string;
  to: string;
  channel: string;
  agent?: string;
  at: string;
  outcome: MessageOutcome | null;
  outcomeRaw: string;
  code?: string;
  notBefore?: string;
  text?: string;
  itemIds: string[];
  stepId: string;
};

export type StepOutcome = {
  stepId: string;
  seq: number;
  summary: SummaryEntry[];
  items: RunItem[];
  messages: RunMessage[];
  mode?: "report" | "live";
  personalDataUntil?: string;
  personalDataRemovedAt?: string;
};

/** `result` of a step row in `GET …/runs/:runId` (without items). */
export type StepResultHead = {
  mode?: "report" | "live";
  summary: SummaryEntry[];
  itemCount: number;
  messageCount: number;
  personalDataUntil?: string;
  personalDataRemovedAt?: string;
};

export type NodeRunState =
  | "done"
  | "recovered"
  | "current"
  | "waiting"
  | "failed"
  | "skipped"
  | "pending";

type Obj = Record<string, unknown>;

const isObj = (value: unknown): value is Obj =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const str = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value : undefined;

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** The graph's phases in display order. Entries without id or label drop. */
export function readPhases(graph: unknown, locale: string): GraphPhase[] {
  if (!isObj(graph)) return [];
  const seen = new Set<string>();
  return list(graph["phases"]).flatMap((entry) => {
    if (!isObj(entry)) return [];
    const id = str(entry["id"]);
    const label = localized(entry["label"], locale);
    if (!id || !label || seen.has(id)) return [];
    seen.add(id);
    const description = localized(entry["description"], locale);
    return [{ id, label, ...(description ? { description } : {}) }];
  });
}

/** ADR 0417 — what an edge means ("montags"), shown instead of its guard. */
export function readTransitionLabel(
  transition: Obj | undefined,
  locale: string,
): string | undefined {
  return transition ? localized(transition["label"], locale) : undefined;
}

export function readStepDisplay(step: Obj, locale: string): StepDisplay {
  const label = localized(step["label"], locale);
  const description = localized(step["description"], locale);
  const phase = str(step["phase"]);
  return {
    ...(label ? { label } : {}),
    ...(description ? { description } : {}),
    ...(phase ? { phase } : {}),
  };
}

const TONES: readonly SummaryTone[] = [
  "success",
  "warning",
  "danger",
  "neutral",
];

function readSummary(value: unknown): SummaryEntry[] {
  return list(value).flatMap((entry) => {
    if (!isObj(entry)) return [];
    const label = str(entry["label"]);
    const raw = entry["value"];
    if (!label || typeof raw !== "number" || !Number.isFinite(raw)) return [];
    const tone = TONES.find((item) => item === entry["tone"]) ?? "neutral";
    return [{ key: str(entry["key"]) ?? label, label, value: raw, tone }];
  });
}

const FIELD_KINDS = ["date", "money", "text"] as const;

function readFields(value: unknown): ItemField[] {
  return list(value).flatMap((entry) => {
    if (!isObj(entry)) return [];
    const label = str(entry["label"]);
    const raw = entry["value"];
    const text =
      typeof raw === "string" || typeof raw === "number" ? String(raw) : "";
    if (!label) return [];
    const kind = FIELD_KINDS.find((item) => item === entry["kind"]) ?? "text";
    return [{ key: str(entry["key"]) ?? label, label, value: text, kind }];
  });
}

function readHistory(value: unknown): ItemHistoryEntry[] {
  return list(value).flatMap((entry) => {
    if (!isObj(entry)) return [];
    const at = str(entry["at"]);
    if (!at) return [];
    const text = str(entry["text"]);
    return [
      {
        at,
        status: readItemStatus(entry["status"]),
        ...(text ? { text } : {}),
      },
    ];
  });
}

function readPerson(value: unknown): RunItem["person"] | undefined {
  if (!isObj(value)) return undefined;
  const name = str(value["name"]);
  const email = str(value["email"]);
  if (!name && !email) return undefined;
  return { ...(name ? { name } : {}), ...(email ? { email } : {}) };
}

function readItems(value: unknown, stepId: string): RunItem[] {
  return list(value).flatMap((entry) => {
    if (!isObj(entry)) return [];
    const id = str(entry["id"]);
    if (!id) return [];
    const statusRaw = str(entry["status"]) ?? "";
    const link = isObj(entry["link"]) ? entry["link"] : null;
    const linkUrl = link ? str(link["url"]) : undefined;
    const person = readPerson(entry["person"]);
    const item: RunItem = {
      id,
      subject: str(entry["subject"]) ?? "",
      fields: readFields(entry["fields"]),
      status: readItemStatus(statusRaw),
      statusRaw,
      history: readHistory(entry["history"]),
      stepId,
    };
    const statusAt = str(entry["statusAt"]);
    const reason = str(entry["reason"]);
    return [
      {
        ...item,
        ...(person ? { person } : {}),
        ...(statusAt ? { statusAt } : {}),
        ...(reason ? { reason } : {}),
        ...(link && linkUrl && /^https:\/\//.test(linkUrl)
          ? { link: { label: str(link["label"]) ?? linkUrl, url: linkUrl } }
          : {}),
      },
    ];
  });
}

function readMessages(value: unknown, stepId: string): RunMessage[] {
  return list(value).flatMap((entry) => {
    if (!isObj(entry)) return [];
    const to = str(entry["to"]);
    if (!to) return [];
    const outcomeRaw = str(entry["outcome"]) ?? "";
    const message: RunMessage = {
      to,
      channel: str(entry["channel"]) ?? "",
      at: str(entry["at"]) ?? "",
      outcome: MESSAGE_OUTCOMES.find((item) => item === outcomeRaw) ?? null,
      outcomeRaw,
      itemIds: list(entry["itemIds"]).flatMap((id) =>
        typeof id === "string" ? [id] : [],
      ),
      stepId,
    };
    const optional = {
      id: str(entry["id"]),
      agent: str(entry["agent"]),
      code: str(entry["code"]),
      notBefore: str(entry["notBefore"]),
      text: str(entry["text"]),
    };
    return [
      {
        ...message,
        ...Object.fromEntries(
          Object.entries(optional).filter(([, item]) => item !== undefined),
        ),
      },
    ];
  });
}

const readMode = (value: unknown): "report" | "live" | undefined =>
  value === "report" || value === "live" ? value : undefined;

/** The head of a step's result in the run read (numbers, no items). */
export function readStepResultHead(value: unknown): StepResultHead | null {
  if (!isObj(value)) return null;
  const mode = readMode(value["mode"]);
  const until = str(value["personalDataUntil"]);
  const removed = str(value["personalDataRemovedAt"]);
  const count = (key: string) =>
    typeof value[key] === "number" ? (value[key] as number) : 0;
  return {
    summary: readSummary(value["summary"]),
    itemCount: count("itemCount"),
    messageCount: count("messageCount"),
    ...(mode ? { mode } : {}),
    ...(until ? { personalDataUntil: until } : {}),
    ...(removed ? { personalDataRemovedAt: removed } : {}),
  };
}

/** One step entry of `GET …/runs/:runId/items`. */
export function readStepOutcome(value: unknown): StepOutcome | null {
  if (!isObj(value)) return null;
  const stepId = str(value["stepId"]);
  if (!stepId) return null;
  const seq = typeof value["seq"] === "number" ? value["seq"] : 0;
  const mode = readMode(value["mode"]);
  const until = str(value["personalDataUntil"]);
  const removed = str(value["personalDataRemovedAt"]);
  return {
    stepId,
    seq,
    summary: readSummary(value["summary"]),
    items: readItems(value["items"], stepId),
    messages: readMessages(value["messages"], stepId),
    ...(mode ? { mode } : {}),
    ...(until ? { personalDataUntil: until } : {}),
    ...(removed ? { personalDataRemovedAt: removed } : {}),
  };
}

/** All step entries of the items read, in run order. */
export function readRunItems(body: unknown): StepOutcome[] {
  const steps = isObj(body) ? list(body["steps"]) : [];
  return steps
    .flatMap((entry) => {
      const outcome = readStepOutcome(entry);
      return outcome ? [outcome] : [];
    })
    .sort((a, b) => a.seq - b.seq);
}

export type RunItemsPage = {
  steps: StepOutcome[];
  /** Where the next page starts; null when this was the last one. */
  next: { cursor?: string; offset?: number } | null;
};

/**
 * One page of the items read. The kernel pages either with `nextCursor` or
 * with `offset`/`limit` and per-step totals; both are understood.
 */
export function readRunItemsPage(body: unknown): RunItemsPage {
  const steps = readRunItems(body);
  if (!isObj(body)) return { steps, next: null };
  const cursor = str(body["nextCursor"]);
  if (cursor) return { steps, next: { cursor } };
  const offset = typeof body["offset"] === "number" ? body["offset"] : 0;
  const limit = typeof body["limit"] === "number" ? body["limit"] : 0;
  const total = list(body["steps"]).reduce<number>((max, entry) => {
    if (!isObj(entry)) return max;
    const items =
      typeof entry["itemTotal"] === "number" ? entry["itemTotal"] : 0;
    const messages =
      typeof entry["messageTotal"] === "number" ? entry["messageTotal"] : 0;
    return Math.max(max, items, messages);
  }, 0);
  return {
    steps,
    next:
      limit > 0 && offset + limit < total ? { offset: offset + limit } : null,
  };
}

/** Per step id, the result head of its newest execution. */
export function stepResultHeads(
  steps: readonly (Pick<ConductorRunStep, "stepId" | "seq"> & {
    result?: unknown;
  })[],
): Map<string, StepResultHead> {
  const heads = new Map<string, StepResultHead>();
  for (const row of [...steps].sort((a, b) => a.seq - b.seq)) {
    const head = readStepResultHead(row.result);
    if (head) heads.set(row.stepId, head);
  }
  return heads;
}

/**
 * The run's items, one per id. A later step's report of the same item wins
 * (Remind says `reminded` of an item Read reported `open`); the order is the
 * order of first appearance. Steps come in run order.
 */
export function mergeItems(outcomes: readonly StepOutcome[]): RunItem[] {
  const byId = new Map<string, RunItem>();
  // Pages repeat steps; a stable sort keeps the run order across pages.
  const ordered = [...outcomes].sort((a, b) => a.seq - b.seq);
  for (const outcome of ordered) {
    for (const item of outcome.items) {
      const earlier = byId.get(item.id);
      byId.set(
        item.id,
        earlier
          ? {
              ...earlier,
              ...item,
              history: item.history.length ? item.history : earlier.history,
              fields: item.fields.length ? item.fields : earlier.fields,
              subject: item.subject || earlier.subject,
            }
          : item,
      );
    }
  }
  return [...byId.values()];
}

export function allMessages(outcomes: readonly StepOutcome[]): RunMessage[] {
  return [...outcomes]
    .sort((a, b) => a.seq - b.seq)
    .flatMap((outcome) => outcome.messages);
}

/** A run is a report run when any step says so: nothing went out. */
export function isReportRun(
  modes: Iterable<{ mode?: "report" | "live" }>,
): boolean {
  return [...modes].some((entry) => entry.mode === "report");
}

/** The newest removal of personal data among the steps, if any. */
export function personalDataRemoved(
  heads: Iterable<{ personalDataRemovedAt?: string }>,
): string | undefined {
  return [...heads]
    .map((head) => head.personalDataRemovedAt)
    .filter((at): at is string => Boolean(at))
    .sort()
    .pop();
}

const ACTIVE = new Set(["running", "waiting"]);

/** What each graph step did in this run, for the canvas and the phase chain. */
export function stepStates(
  run: Pick<ConductorRun, "status" | "currentStepId">,
  steps: readonly Pick<ConductorRunStep, "stepId" | "seq" | "errorCode">[],
  graphStepIds: readonly string[],
): Map<string, NodeRunState> {
  const sorted = [...steps].sort((a, b) => a.seq - b.seq);
  const last = sorted[sorted.length - 1];
  const states = new Map<string, NodeRunState>();
  for (const row of sorted) {
    const failedHere =
      run.status === "failed" && row === last && Boolean(row.errorCode);
    states.set(
      row.stepId,
      failedHere ? "failed" : row.errorCode ? "recovered" : "done",
    );
  }
  const active = ACTIVE.has(run.status);
  if (active && run.currentStepId) {
    states.set(
      run.currentStepId,
      run.status === "waiting" ? "waiting" : "current",
    );
  }
  if (
    run.status === "failed" &&
    run.currentStepId &&
    !states.has(run.currentStepId)
  ) {
    states.set(run.currentStepId, "failed");
  }
  for (const stepId of graphStepIds) {
    if (!states.has(stepId)) states.set(stepId, active ? "pending" : "skipped");
  }
  return states;
}

export type PhaseState = "done" | "current" | "failed" | "pending" | "skipped";

const PHASE_RANK: Record<NodeRunState, number> = {
  failed: 6,
  current: 5,
  waiting: 5,
  recovered: 3,
  done: 3,
  pending: 1,
  skipped: 0,
};

/** One phase's state: the most urgent state among its steps. */
export function phaseState(
  stepIds: readonly string[],
  states: ReadonlyMap<string, NodeRunState>,
): PhaseState {
  const top = stepIds
    .map((stepId) => states.get(stepId) ?? "pending")
    .reduce<NodeRunState>(
      (best, state) => (PHASE_RANK[state] > PHASE_RANK[best] ? state : best),
      "skipped",
    );
  if (top === "failed") return "failed";
  if (top === "current" || top === "waiting") return "current";
  if (top === "done" || top === "recovered") return "done";
  return top === "pending" ? "pending" : "skipped";
}

/** Phase ids in display order, with an implicit last phase for the rest. */
export const UNPHASED = "__unphased";

export function groupByPhase<T extends { phase?: string }>(
  steps: readonly T[],
  phases: readonly GraphPhase[],
): { phaseId: string; steps: T[] }[] {
  const known = new Set(phases.map((phase) => phase.id));
  const groups = phases.map((phase) => ({
    phaseId: phase.id,
    steps: steps.filter((step) => step.phase === phase.id),
  }));
  const rest = steps.filter((step) => !step.phase || !known.has(step.phase));
  return rest.length ? [...groups, { phaseId: UNPHASED, steps: rest }] : groups;
}
