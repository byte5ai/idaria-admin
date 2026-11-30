import type { UpdateStatus } from "@/lib/core/api";

/**
 * The version the manual commands name. Only a release the kernel reports as
 * newer than the running one (`releaseIsNewer`); otherwise the latest tag may
 * be older than what runs, and copying the command would downgrade.
 */
export function manualUpdateTarget(
  status: Pick<UpdateStatus, "latest" | "updateAvailable">,
): string | null {
  return status.updateAvailable && status.latest ? status.latest.tag : null;
}
