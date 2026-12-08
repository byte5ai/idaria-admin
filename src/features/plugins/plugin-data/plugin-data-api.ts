/**
 * #2574 (ADR 0425, D2) — the data an uninstalled plugin left behind.
 *
 * Mirrors `middleware/src/routes/pluginData.ts` and the types it answers with
 * (`platform/pluginDataInventory.ts`, `pluginDataAttribution.ts`,
 * `pluginDataMemory.ts`, `pluginDataService.ts`, `pluginDataPurge.ts`).
 */
import { ApiError } from "@/lib/core/api";

const BASE = "/bot-api/v1/admin/runtime/plugin-data";

export type RelationKind =
  "table" | "partitioned_table" | "view" | "materialized_view" | "sequence";

export interface CountedRelation {
  name: string;
  kind: RelationKind;
  /** `null` for views and sequences, or when unknown. */
  rows: number | null;
  /** `rows` is the planner's estimate, shown with „≈“. */
  estimated: boolean;
}

export interface AttributedRelation extends CountedRelation {
  evidence: "ledger" | "migration";
}

export interface UnattributedRelation extends CountedRelation {
  /** Other known ids whose `plg_<folded>_` prefix this name also starts with. */
  also_prefix_of: string[];
}

/** A relation the plugin's own migrations created outside its `plg_`
 *  prefix (channel-teams `teams_question_cards`). Kept unless included. */
export type OutsidePrefixRelation = CountedRelation;

export type ContestReason =
  "claimed" | "foreign_prefix" | "installed_prefix" | "unreadable_migrations";

export interface ContestedRelation {
  name: string;
  kind: RelationKind;
  /** Why it may be another plugin's; absent on an older kernel. */
  reason?: ContestReason;
  /** The other plugins this name may belong to. */
  claimed_by: string[];
}

export interface ArchetypeInventory {
  schema: string;
  schema_exists: boolean;
  relations: CountedRelation[];
  roles: string[];
  /** Other known ids folding to the same names: schema and roles then stay. */
  shared_with: string[];
  agents_stay_disabled: boolean;
}

export interface KernelTableInventory {
  name: string;
  rows: number | null;
  estimated: boolean;
  /** Its rows name files in the attachment object store. */
  holds_object_files?: true;
}

export type MemoryTreeKind = "plugin_wide" | "agent_scope" | "claimed_tree";

export interface PluginMemoryTree {
  path: string;
  kind: MemoryTreeKind;
  claim_record?: string;
}

export interface InventoryWarning {
  code: string;
  file?: string;
  name?: string;
}

export interface PluginDataInventory {
  plugin_id: string;
  table_prefix: string;
  installed: boolean;
  package_missing: boolean;
  /** The memory store could not be read: memory is neither listed nor
   *  deleted. Absent on an older kernel (then a warning says so). */
  memory_unavailable?: boolean;
  relations: AttributedRelation[];
  unattributed: UnattributedRelation[];
  /** Absent on a kernel before the ADR 0425 review fixes. */
  named_outside_prefix?: OutsidePrefixRelation[];
  contested: ContestedRelation[];
  archetype: ArchetypeInventory;
  kernel_tables: KernelTableInventory[];
  memory: PluginMemoryTree[];
  /** Unattributed (or outside-prefix) relations selected for deletion. */
  include: string[];
  warnings: InventoryWarning[];
  /** Not every known plugin id could be read: attribution may be short, and
   *  a delete is refused with 503 `plugin_data.unavailable`. */
  known_ids_incomplete?: boolean;
}

/** `GET /plugin-data/:id`. The token only when the plugin is not installed. */
export interface PluginDataPreview {
  inventory: PluginDataInventory;
  previewToken?: string;
  previewExpiresAt?: string;
}

export interface LeftoverPlugin {
  plugin_id: string;
  package_missing: boolean;
  relations: number;
  unattributed: number;
  archetype_schema: boolean;
  archetype_roles: number;
  kernel_tables_with_rows: number;
  memory_trees: number;
}

export interface UnknownNamespace {
  kind: "relation" | "schema" | "role";
  name: string;
}

export interface LeftoverListing {
  plugins: LeftoverPlugin[];
  unknown_namespaces: UnknownNamespace[];
}

export interface MemoryDeleteOutcome {
  deleted: string[];
  failed: string[];
}

export interface ObjectDeleteOutcome {
  deleted: number;
  failed: number;
  /** Left in place: the kernel has no object store that deletes. */
  not_deleted: number;
  /** Outside the attachment prefix, or still referenced by a kernel row. */
  skipped?: number;
  /** Keys still in the store after the purge (a count; the keys are only in
   *  the audit row). Absent on an older kernel. */
  keys_left?: number;
}

export interface PluginDataPurgeResult {
  plugin_id: string;
  dropped: string[];
  emptied_kernel_tables: string[];
  archetype_dropped: boolean;
  memory: MemoryDeleteOutcome;
  objects: ObjectDeleteOutcome;
  /** No memory store was reachable: the memory trees were not deleted. */
  memory_unavailable?: boolean;
  followup_audit_failed?: true;
}

export interface PluginDataPurgeRequest {
  /** The plugin id, typed by the operator. */
  confirm: string;
  previewToken: string;
  include: string[];
}

function itemUrl(pluginId: string): string {
  return `${BASE}/${encodeURIComponent(pluginId)}`;
}

/** The URL of a preview for exactly this selection of unattributed names. */
export function previewUrl(
  pluginId: string,
  include: readonly string[],
): string {
  if (include.length === 0) return itemUrl(pluginId);
  const names = [...new Set(include)].sort().join(",");
  return `${itemUrl(pluginId)}?include=${encodeURIComponent(names)}`;
}

async function request<T>(
  method: "GET" | "DELETE",
  url: string,
  body?: unknown,
): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: {
      accept: "application/json",
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new ApiError(
      res.status,
      `${method} plugin-data failed: ${String(res.status)}`,
      text,
    );
  }
  return (await res.json()) as T;
}

export function listPluginData(): Promise<LeftoverListing> {
  return request<LeftoverListing>("GET", BASE);
}

export function getPluginData(
  pluginId: string,
  include: readonly string[] = [],
): Promise<PluginDataPreview> {
  return request<PluginDataPreview>("GET", previewUrl(pluginId, include));
}

export function deletePluginData(
  pluginId: string,
  body: PluginDataPurgeRequest,
): Promise<PluginDataPurgeResult> {
  return request<PluginDataPurgeResult>("DELETE", itemUrl(pluginId), {
    confirm: body.confirm,
    previewToken: body.previewToken,
    include: [...new Set(body.include)].sort(),
  });
}
