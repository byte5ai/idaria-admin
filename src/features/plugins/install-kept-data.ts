/**
 * #2650 (ADR 0441 in the core) — an earlier installation of a plugin id left
 * memory trees, rows in its kernel tables and/or object-store files. The
 * kernel refuses the new install job with 409 `install.kept_data` until the
 * operator adopts that data (`adopt_kept_data: true`) or deletes it first.
 *
 * The summary is informational only: a shape this build does not know still
 * leaves the refusal confirmable, with a generic text.
 */

export const KEPT_DATA_CODE = "install.kept_data";
export const KEPT_DATA_UNREADABLE_CODE = "install.kept_data_unreadable";

export const KEPT_MEMORY_TREE_KINDS = [
  "plugin_wide",
  "agent_scope",
  "claimed_tree",
] as const;

export type KeptMemoryTreeKind = (typeof KEPT_MEMORY_TREE_KINDS)[number];

export type KeptMemoryTree = {
  path: string;
  /** `null` for a kind this build does not know. */
  kind: KeptMemoryTreeKind | null;
};

export type KeptKernelTable = {
  name: string;
  /** `null` when the kernel could not count. */
  rows: number | null;
  estimated: boolean;
};

export type KeptDataSummary = {
  memoryTrees: KeptMemoryTree[];
  kernelTables: KeptKernelTable[];
  /** `null` when the kernel could not count. */
  objectFiles: number | null;
};

function isRecord(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === "object" && raw !== null && !Array.isArray(raw);
}

function count(raw: unknown): number | null {
  return typeof raw === "number" && Number.isFinite(raw) && raw >= 0
    ? raw
    : null;
}

function memoryTree(raw: unknown): KeptMemoryTree | null {
  if (!isRecord(raw) || typeof raw.path !== "string" || raw.path === "") {
    return null;
  }
  const kind = (KEPT_MEMORY_TREE_KINDS as readonly unknown[]).includes(raw.kind)
    ? (raw.kind as KeptMemoryTreeKind)
    : null;
  return { path: raw.path, kind };
}

function kernelTable(raw: unknown): KeptKernelTable | null {
  if (!isRecord(raw) || typeof raw.name !== "string" || raw.name === "") {
    return null;
  }
  return {
    name: raw.name,
    rows: count(raw.rows),
    estimated: raw.estimated === true,
  };
}

function entries<T>(raw: unknown, parse: (entry: unknown) => T | null): T[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(parse).filter((entry): entry is T => entry !== null);
}

/**
 * The `kept_data` summary of a refusal or a profile skip; `null` when it is
 * missing or not an object. Malformed entries are dropped, not guessed at.
 */
export function parseKeptDataSummary(raw: unknown): KeptDataSummary | null {
  if (!isRecord(raw)) return null;
  return {
    memoryTrees: entries(raw.memory_trees, memoryTree),
    kernelTables: entries(raw.kernel_tables, kernelTable),
    objectFiles: count(raw.object_files),
  };
}

/** Nothing to list in the summary: show the generic text only. */
export function isBlankKeptData(summary: KeptDataSummary | null): boolean {
  return (
    summary === null ||
    (summary.memoryTrees.length === 0 &&
      summary.kernelTables.length === 0 &&
      summary.objectFiles === 0)
  );
}
