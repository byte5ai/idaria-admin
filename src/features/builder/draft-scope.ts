import type {
  DraftQuotaSnapshot,
  DraftSummary,
} from "@/lib/core/builder-types";

export const DRAFT_SCOPES = ["draft", "published", "deleted"] as const;
export type DraftScope = (typeof DRAFT_SCOPES)[number];

/** Old links used `installed` and `active`. */
export function parseDraftScope(
  raw: string | string[] | undefined,
): DraftScope {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === "published" || value === "installed") return "published";
  if (value === "deleted") return "deleted";
  return "draft";
}

export function draftScopeHref(scope: DraftScope): string {
  return scope === "draft"
    ? "/capabilities/builder"
    : `/capabilities/builder?scope=${scope}`;
}

export function visibleDrafts(
  active: readonly DraftSummary[],
  deleted: readonly DraftSummary[],
  scope: DraftScope,
): readonly DraftSummary[] {
  if (scope === "deleted") return deleted;
  if (scope === "published") {
    return active.filter((draft) => draft.status === "published");
  }
  return active.filter((draft) => draft.status !== "published");
}

/** Without a server answer the catalogue's defaults apply. */
export function quotaOrDefault(
  quota: DraftQuotaSnapshot | undefined,
  used: number,
): DraftQuotaSnapshot {
  if (quota) return quota;
  const cap = 50;
  const warnAt = 40;
  return {
    used,
    cap,
    warnAt,
    remaining: Math.max(0, cap - used),
    warning: used >= warnAt,
    exceeded: used >= cap,
  };
}

export function modelShortLabel(id: string): string {
  return id.includes(":") ? id.slice(id.indexOf(":") + 1) : id;
}
