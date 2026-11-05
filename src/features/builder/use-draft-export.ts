"use client";

import { useCallback, useState } from "react";

import { captureSnapshot, snapshotDownloadUrl } from "@/lib/core/api";

export type DraftExportFormat = "plugin" | "bundle";

/** Captures a content-addressed snapshot first, then downloads it. */
export function useDraftExport(draftId: string) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);

  const run = useCallback(
    async (format: DraftExportFormat) => {
      setBusy(true);
      setError(undefined);
      await captureSnapshot(draftId)
        .then((snapshot) => {
          const base = snapshotDownloadUrl(draftId, snapshot.snapshot_id);
          window.location.assign(
            format === "bundle" ? `${base}?format=bundle` : base,
          );
          return snapshot;
        })
        .catch((cause: unknown) => setError(cause))
        .finally(() => setBusy(false));
    },
    [draftId],
  );

  return { busy, error, run, clearError: () => setError(undefined) };
}
