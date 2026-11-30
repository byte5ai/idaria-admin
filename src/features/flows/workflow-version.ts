import type { ConductorWorkflow } from "@/lib/core/api";

/**
 * The active version as people know it (`v2`). The kernel sends its number
 * next to the id (`activeVersionNumber`, not in the shared type yet); an
 * older kernel without it shows the short id.
 */
export function versionLabel(
  workflow: ConductorWorkflow & { activeVersionNumber?: number | null },
  label: (version: number) => string,
): string {
  if (!workflow.activeVersionId) return "–";
  const number = workflow.activeVersionNumber;
  return typeof number === "number"
    ? label(number)
    : workflow.activeVersionId.slice(0, 8);
}
