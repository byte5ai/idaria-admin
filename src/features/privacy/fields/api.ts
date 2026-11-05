import { ApiError } from "@/lib/core/api";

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
