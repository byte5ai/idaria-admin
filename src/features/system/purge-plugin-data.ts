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

/** The parts of the `pluginData` block this screen reads. */
export interface PurgePluginData {
  unreachable?: PluginUnreachableTable[];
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
