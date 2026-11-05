import type { FieldClassificationStatus } from "@/lib/core/api";

export const FIELDS_PATH = "/privacy/fields";
export const FIELDS_LEGACY_PATH = `${FIELDS_PATH}?view=legacy`;
export const EVIDENCE_PATH = "/privacy/evidence";
export const REPORTS_PATH = "/privacy/reports";

export function fieldsHref(
  status: FieldClassificationStatus,
  tool: string | null,
  field?: string,
): string {
  const params = new URLSearchParams({ status });
  if (tool) params.set("tool", tool);
  if (field) params.set("field", field);
  return `${FIELDS_PATH}?${params.toString()}`;
}

export function evidenceHref(turnId: string): string {
  return `${EVIDENCE_PATH}?turn=${encodeURIComponent(turnId)}`;
}
