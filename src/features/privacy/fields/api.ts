import {
  ApiError,
  FIELD_CLASSIFICATION_STATUSES,
  type FieldBulkResult,
  type FieldClassificationItem,
  type FieldClassificationReason,
  type FieldClassificationStatus,
} from "@/lib/core/api";

export type RecomputeDryRun = {
  enabled: boolean;
  candidates: number;
  eligible: number;
  wouldRevoke: number;
};

const RECOMPUTE_URL =
  "/bot-api/v1/admin/privacy/field-classification/recompute?dryRun=1";

/** What a recompute would change; runs nothing and writes nothing. */
export async function previewRecompute(): Promise<RecomputeDryRun> {
  const res = await fetch(RECOMPUTE_URL, {
    method: "POST",
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new ApiError(res.status, `recompute dry run: ${res.status}`, body);
  }
  return (await res.json()) as RecomputeDryRun;
}

/** `entry` of a 409 body (`covered_by_legacy`). */
export function conflictEntry(error: ApiError): string {
  try {
    const body = JSON.parse(error.body) as { entry?: unknown } | null;
    return typeof body?.entry === "string" ? body.entry : "";
  } catch {
    return "";
  }
}

// --- Plugin-declared non-personal columns (ADR 0430 in the core) ------------

const FIELDS_URL = "/bot-api/v1/admin/privacy/field-classification";
const STATUSES: ReadonlySet<unknown> = new Set(FIELD_CLASSIFICATION_STATUSES);

/** A list item as the kernel sends it since ADR 0430. Older kernels omit
 *  `declaredBy` and `overridable`. */
export type FieldItem = FieldClassificationItem & {
  /** The plugin whose tool declares this column not personal. */
  declaredBy?: string | null;
  /** The classifier rates the field personal: only the override releases
   *  it (the kernel's own rule, the same as its decision route). */
  overridable?: boolean;
};

/** A reason as the kernel sends it since ADR 0430: `plugin_declared` and
 *  `declaration_withdrawn` name the plugin. */
export type FieldReason = FieldClassificationReason & { pluginId?: string };

/** The plugin that declares the field's column not personal, if one does. */
export function declaredByOf(item: FieldItem): string | null {
  return typeof item.declaredBy === "string" && item.declaredBy.length > 0
    ? item.declaredBy
    : null;
}

export type DeclaredTool = { toolName: string; fields: string[] };

/** One declared field as the declared list names it. */
export type DeclaredFieldRef = {
  id: string;
  toolName: string;
  scope: string;
  fieldPath: string;
  status: FieldClassificationStatus;
};

export type DeclaredPlugin = {
  pluginId: string;
  tools: DeclaredTool[];
  /** Fields one take-over would apply (`openFields.length`). */
  open: number;
  /** Exactly these ids go into a take-over the admin confirms. */
  openFields: DeclaredFieldRef[];
  /** Rated personal (also a revoked auto-approval of a field personal now):
   *  released one by one with the override. */
  needsOverride: DeclaredFieldRef[];
  /** A name near-miss in the sampled values: confirmed one by one. */
  needsReview: DeclaredFieldRef[];
  covered: number;
  withdrawn: number;
  notSeenYet: number;
};

export type DeclaredAcceptResult = FieldBulkResult;

async function readJson<T>(res: Response, what: string): Promise<T> {
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new ApiError(res.status, `${what}: ${res.status}`, body);
  }
  return (await res.json()) as T;
}

function postJson<T>(url: string, body: unknown, what: string): Promise<T> {
  return fetch(url, {
    method: "POST",
    credentials: "include",
    cache: "no-store",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  }).then((res) => readJson<T>(res, what));
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function parseTool(raw: unknown): DeclaredTool | null {
  if (typeof raw !== "object" || raw === null) return null;
  const tool = raw as Record<string, unknown>;
  if (typeof tool["toolName"] !== "string") return null;
  const fields = Array.isArray(tool["fields"])
    ? tool["fields"].filter((f): f is string => typeof f === "string")
    : [];
  return { toolName: tool["toolName"], fields };
}

function parseFieldRef(raw: unknown): DeclaredFieldRef | null {
  if (typeof raw !== "object" || raw === null) return null;
  const field = raw as Record<string, unknown>;
  if (typeof field["id"] !== "string") return null;
  // An unknown status would build a deep link to no list.
  if (!STATUSES.has(field["status"])) return null;
  return {
    id: field["id"],
    toolName: text(field["toolName"]),
    scope: text(field["scope"]),
    fieldPath: text(field["fieldPath"]),
    status: field["status"] as FieldClassificationStatus,
  };
}

function presentOnly<T>(values: readonly (T | null)[]): T[] {
  return values.filter((value): value is T => value !== null);
}

function fieldRefs(raw: unknown): DeclaredFieldRef[] {
  return Array.isArray(raw) ? presentOnly(raw.map(parseFieldRef)) : [];
}

export function parseDeclaredPlugins(body: unknown): DeclaredPlugin[] {
  const raw =
    typeof body === "object" && body !== null
      ? (body as { plugins?: unknown }).plugins
      : undefined;
  if (!Array.isArray(raw)) return [];
  return presentOnly(
    raw.map((entry: unknown): DeclaredPlugin | null => {
      if (typeof entry !== "object" || entry === null) return null;
      const p = entry as Record<string, unknown>;
      if (typeof p["pluginId"] !== "string" || p["pluginId"].length === 0) {
        return null;
      }
      return {
        pluginId: p["pluginId"],
        tools: Array.isArray(p["tools"])
          ? presentOnly(p["tools"].map(parseTool))
          : [],
        open: count(p["open"]),
        openFields: fieldRefs(p["openFields"]),
        needsOverride: fieldRefs(p["needsOverride"]),
        needsReview: fieldRefs(p["needsReview"]),
        covered: count(p["covered"]),
        withdrawn: count(p["withdrawn"]),
        notSeenYet: count(p["notSeenYet"]),
      };
    }),
  );
}

/** Every plugin whose tools declare columns not personal. A kernel before
 *  ADR 0430 answers 404: no plugin declares anything there. */
export async function listDeclaredPlugins(): Promise<DeclaredPlugin[]> {
  const res = await fetch(`${FIELDS_URL}/declared`, {
    credentials: "include",
    cache: "no-store",
  });
  if (res.status === 404) return [];
  return parseDeclaredPlugins(await readJson<unknown>(res, "declared list"));
}

export function declaredAcceptUrl(pluginId: string): string {
  return `${FIELDS_URL}/declared/${encodeURIComponent(pluginId)}/accept`;
}

/**
 * Take a plugin's declaration over for exactly the fields the admin saw
 * (`ids` from `openFields`): one bulk batch, undoable like every bulk accept
 * while it is the latest. A field rated personal comes back skipped with
 * reason `personal` (it needs the override), one with a name near-miss with
 * `detector_hit` (it needs the admin's own confirm).
 */
export async function acceptPluginDeclaration(
  pluginId: string,
  ids: readonly string[],
): Promise<DeclaredAcceptResult> {
  const body = await postJson<Partial<DeclaredAcceptResult>>(
    declaredAcceptUrl(pluginId),
    { ids },
    "declared accept",
  );
  return {
    batchId: typeof body.batchId === "string" ? body.batchId : null,
    applied: Array.isArray(body.applied) ? body.applied : [],
    skipped: Array.isArray(body.skipped) ? body.skipped : [],
    remaining: count(body.remaining),
  };
}

/** Skips of a take-over with this reason (`personal`: needs the single
 *  override; `detector_hit`: needs the admin's own confirm). */
export function skipsWithReason(
  result: DeclaredAcceptResult,
  reason: string,
): number {
  return result.skipped.filter((skip) => skip.reason === reason).length;
}

/**
 * Release a field the classifier rates personal (the admin's "release
 * anyway"). Audited by the kernel as `privacy.field_override`.
 */
export function overrideFieldClassification(
  id: string,
  fingerprint: string,
): Promise<{ item: FieldClassificationItem }> {
  return postJson<{ item: FieldClassificationItem }>(
    `${FIELDS_URL}/${encodeURIComponent(id)}/decision`,
    { action: "confirm", fingerprint, override: true },
    "field override",
  );
}

/** A 409 on a confirm that the override would allow. */
export function isOverridable(error: unknown): boolean {
  if (!(error instanceof ApiError) || error.status !== 409) return false;
  try {
    const body = JSON.parse(error.body) as { overridable?: unknown } | null;
    return body?.overridable === true;
  } catch {
    return false;
  }
}
