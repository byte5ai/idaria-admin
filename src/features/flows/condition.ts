import { safeJson } from "./api";

export type ConditionOp =
  "eq" | "ne" | "gt" | "lt" | "gte" | "lte" | "exists" | "in" | "matches";

export const CONDITION_OPS: readonly ConditionOp[] = [
  "eq",
  "ne",
  "gt",
  "lt",
  "gte",
  "lte",
  "exists",
  "in",
  "matches",
];

export const CONDITION_PATHS = [
  "stepResult.approved",
  "stepResult.text",
  "ctx",
];

export type ConditionRow = {
  id: string;
  path: string;
  op: ConditionOp;
  value: string;
};

export type ConditionState = {
  mode: "rows" | "raw";
  combiner: "and" | "or";
  rows: ConditionRow[];
  raw: string;
};

let rowSequence = 0;
export const nextRowId = (): string => `row-${(rowSequence += 1)}`;

/** JSON first, plain text otherwise, so `true`, `42` and `abc` all work. */
export function coerceValue(value: string): unknown {
  const text = value.trim();
  if (text === "") return "";
  const parsed = safeJson(text);
  return parsed === undefined ? value : parsed;
}

function rowToPredicate(row: ConditionRow): Record<string, unknown> {
  if (row.op === "exists") return { op: "exists", path: row.path };
  if (row.op === "matches") {
    return { op: "matches", path: row.path, value: row.value };
  }
  if (row.op === "in") {
    const value = row.value
      .split(",")
      .map((part) => part.trim())
      .filter((part) => part.length > 0)
      .map(coerceValue);
    return { op: "in", path: row.path, value };
  }
  return { op: row.op, path: row.path, value: coerceValue(row.value) };
}

function predicateToRow(
  predicate: Record<string, unknown>,
): ConditionRow | null {
  const op = predicate["op"];
  if (typeof op !== "string" || !CONDITION_OPS.includes(op as ConditionOp)) {
    return null;
  }
  const path = typeof predicate["path"] === "string" ? predicate["path"] : "";
  const base = { id: nextRowId(), path, op: op as ConditionOp };
  const raw = predicate["value"];
  if (op === "exists") return { ...base, value: "" };
  if (op === "matches") {
    return { ...base, value: typeof raw === "string" ? raw : "" };
  }
  if (op === "in") {
    const list = Array.isArray(raw) ? raw : [];
    // Comma-joined text only survives for comma-free scalars.
    const fits = list.every((item) =>
      typeof item === "string"
        ? !item.includes(",")
        : typeof item === "number" || typeof item === "boolean",
    );
    if (!fits) return null;
    const text = list.map((item) =>
      typeof item === "string" ? item : JSON.stringify(item),
    );
    return { ...base, value: text.join(", ") };
  }
  return { ...base, value: JSON.stringify(raw ?? null) };
}

export function parseCondition(json: string): ConditionState {
  const base: ConditionState = {
    mode: "rows",
    combiner: "and",
    rows: [],
    raw: "",
  };
  const text = (json ?? "").trim();
  if (!text) return base;
  const parsed = safeJson(text);
  if (parsed === undefined) return { ...base, mode: "raw", raw: json };
  const pretty = JSON.stringify(parsed, null, 2);
  if (!parsed || typeof parsed !== "object") {
    return { ...base, mode: "raw", raw: pretty };
  }
  const object = parsed as Record<string, unknown>;
  if (
    (object["op"] === "and" || object["op"] === "or") &&
    Array.isArray(object["args"])
  ) {
    const rows = object["args"].map((arg) =>
      arg && typeof arg === "object"
        ? predicateToRow(arg as Record<string, unknown>)
        : null,
    );
    return rows.every((row): row is ConditionRow => row !== null)
      ? { ...base, combiner: object["op"], rows }
      : { ...base, mode: "raw", raw: pretty };
  }
  const single = predicateToRow(object);
  return single
    ? { ...base, rows: [single] }
    : { ...base, mode: "raw", raw: pretty };
}

export function buildCondition(state: ConditionState): string {
  if (state.mode === "raw") return state.raw.trim();
  const usable = state.rows.filter((row) => row.path.trim().length > 0);
  const [first] = usable;
  if (!first) return "";
  if (usable.length === 1) return JSON.stringify(rowToPredicate(first));
  return JSON.stringify({
    op: state.combiner,
    args: usable.map(rowToPredicate),
  });
}

const OP_SIGN: Partial<Record<ConditionOp, string>> = {
  eq: "=",
  ne: "≠",
  gt: ">",
  lt: "<",
  gte: "≥",
  lte: "≤",
};

/** Short canvas label: `approved = true`. Null for complex conditions. */
export function conditionLabel(json: string): string | null {
  const state = parseCondition(json);
  if (state.mode === "raw" || state.rows.length !== 1) return null;
  const [row] = state.rows;
  if (!row) return null;
  const path = row.path.replace(/^stepResult\./, "");
  const sign = OP_SIGN[row.op];
  if (sign) return `${path} ${sign} ${row.value}`;
  return `${path} ${row.op} ${row.value}`.trim();
}
