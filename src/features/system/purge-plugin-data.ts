/**
 * ADR 0426 — the plugin layer of a user purge (`pluginData` in the preview
 * and the result of `routes/memoryPurgePluginData.ts`): what it cannot reach
 * and why, and the warnings it raises.
 */

/** A table the plugin layer skips, with the kernel's reason. */
export interface PluginUnreachableTable {
  pluginId: string;
  table: string;
  reason: string;
}

/** A table the plugin layer reaches (planned, or done in the result). */
export interface PluginReachedTable {
  pluginId: string;
  table: string;
  action: "delete" | "anonymize";
  /** `null`: the count ran out of its budget; the delete still runs. */
  rows: number | null;
  /** The plugin no longer declares the table; its last declaration holds. */
  withdrawn?: boolean;
}

/** A plugin whose own tables nobody declared; the kernel names no table. */
export interface PluginUndeclared {
  pluginId: string;
  tables: number;
}

/** A count of the preview that failed, with the SQLSTATE class only. */
export interface PluginCountFailure {
  pluginId: string;
  table: string;
  sqlStateClass: string;
}

/** The parts of the `pluginData` block this screen reads. */
export interface PurgePluginData {
  tables?: PluginReachedTable[];
  unreachable?: PluginUnreachableTable[];
  undeclared?: PluginUndeclared[];
  countFailed?: PluginCountFailure[];
  declarationsPending?: string[];
}

/** `UnreachableReason` of `services/pluginPersonDataCatalog.ts`, each with a
 *  text under `plugin_unreachable.<reason>`. */
export const UNREACHABLE_REASONS = [
  "column_missing",
  "json_path_not_json",
  "set_type_mismatch",
  "set_not_nullable",
  "set_too_long",
  "set_unique_conflict",
  "json_column_without_path",
  "array_column",
  "contested",
  "invalid_declaration",
  "kernel_relation",
  "sql_not_declared",
  "unique_check_failed",
] as const;

export type UnreachableReason = (typeof UNREACHABLE_REASONS)[number];

const KNOWN_REASONS: ReadonlySet<string> = new Set(UNREACHABLE_REASONS);

/** The text key of a reason; a reason this UI predates gets the generic one. */
export function unreachableReasonKey(reason: string): string {
  return KNOWN_REASONS.has(reason)
    ? `plugin_unreachable.${reason}`
    : "plugin_unreachable.unknown";
}

/** Warning codes of the plugin layer (`PurgeWarning` in `memoryPurge.ts`),
 *  each with a text under `warning.<code>`. */
export const PLUGIN_WARNING_CODES = [
  "plugin_data_undeclared",
  "plugin_data_unreachable",
  "plugin_free_text_not_searched",
  "plugin_files_left",
  "plugin_count_failed",
  "plugin_data_declarations_pending",
  "plugin_ledger_unreadable",
  "plugin_evidence_unavailable",
] as const;

/** The skipped tables, tolerant of an older kernel that sends none. */
export function unreachableTables(
  data: PurgePluginData | undefined,
): PluginUnreachableTable[] {
  return (data?.unreachable ?? []).filter(
    (u) =>
      typeof u.pluginId === "string" &&
      typeof u.table === "string" &&
      typeof u.reason === "string",
  );
}

/** One line of the plugin section: the state of a table, or of a plugin
 *  where the kernel names no table (undeclared, declaration pending). */
export type PluginTableState =
  | {
      state: "reached";
      pluginId: string;
      table: string;
      action: "delete" | "anonymize";
      rows: number | null;
      withdrawn: boolean;
      /** SQLSTATE class of a failed count. */
      countFailedClass?: string;
    }
  | { state: "unreachable"; pluginId: string; table: string; reason: string }
  | { state: "undeclared"; pluginId: string; tables: number }
  | { state: "pending"; pluginId: string };

const STATE_ORDER: Record<PluginTableState["state"], number> = {
  pending: 0,
  reached: 1,
  unreachable: 2,
  undeclared: 3,
};

function isText(value: unknown): value is string {
  return typeof value === "string";
}

function reached(data: PurgePluginData): PluginTableState[] {
  const failed = (data.countFailed ?? []).filter(
    (f) => isText(f.pluginId) && isText(f.table) && isText(f.sqlStateClass),
  );
  const failedClass = (pluginId: string, table: string) =>
    failed.find((f) => f.pluginId === pluginId && f.table === table)
      ?.sqlStateClass;
  const tables: PluginTableState[] = (data.tables ?? [])
    .filter((t) => isText(t.pluginId) && isText(t.table))
    .map((t) => {
      const countFailedClass = failedClass(t.pluginId, t.table);
      return {
        state: "reached",
        pluginId: t.pluginId,
        table: t.table,
        action: t.action === "anonymize" ? "anonymize" : "delete",
        rows: typeof t.rows === "number" ? t.rows : null,
        withdrawn: t.withdrawn === true,
        ...(countFailedClass === undefined ? {} : { countFailedClass }),
      };
    });
  // A failed count the table list does not name is still deleted.
  const orphans: PluginTableState[] = failed
    .filter(
      (f) =>
        !tables.some(
          (t) =>
            t.state === "reached" &&
            t.pluginId === f.pluginId &&
            t.table === f.table,
        ),
    )
    .map((f) => ({
      state: "reached",
      pluginId: f.pluginId,
      table: f.table,
      action: "delete",
      rows: null,
      withdrawn: false,
      countFailedClass: f.sqlStateClass,
    }));
  return [...tables, ...orphans];
}

/**
 * The state of every plugin table the purge looked at, grouped by plugin:
 * reached, unreachable with the kernel's reason, not declared, declaration
 * pending. Empty for an older kernel without the block.
 */
export function pluginTableStates(
  data: PurgePluginData | undefined,
): PluginTableState[] {
  if (!data) return [];
  const states: PluginTableState[] = [
    ...(data.declarationsPending ?? [])
      .filter(isText)
      .map((pluginId): PluginTableState => ({ state: "pending", pluginId })),
    ...reached(data),
    ...unreachableTables(data).map((u): PluginTableState => ({
      state: "unreachable",
      ...u,
    })),
    ...(data.undeclared ?? [])
      .filter((u) => isText(u.pluginId) && typeof u.tables === "number")
      .map((u): PluginTableState => ({
        state: "undeclared",
        pluginId: u.pluginId,
        tables: u.tables,
      })),
  ];
  return [...states].sort(
    (a, b) =>
      a.pluginId.localeCompare(b.pluginId) ||
      STATE_ORDER[a.state] - STATE_ORDER[b.state],
  );
}
