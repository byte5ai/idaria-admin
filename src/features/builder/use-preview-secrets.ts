"use client";

import { useCallback, useEffect, useState } from "react";

import {
  clearPreviewSecrets,
  getPreviewSecretsStatus,
  setPreviewSecrets,
} from "@/lib/core/api";

/** Which test credentials are buffered. Values never come back. */
export function usePreviewSecrets(draftId: string) {
  const [keys, setKeys] = useState<readonly string[]>([]);
  const [persistent, setPersistent] = useState<boolean | null>(null);

  const refresh = useCallback(async () => {
    await getPreviewSecretsStatus(draftId)
      .then((result) => {
        setKeys(result.keys);
        setPersistent(result.persistent ?? null);
        return result;
      })
      .catch(() => undefined);
  }, [draftId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  /** Only non-empty values are sent; siblings on the server stay. */
  const save = useCallback(
    async (values: Record<string, string>) => {
      const filled = Object.fromEntries(
        Object.entries(values).filter(([, value]) => value.length > 0),
      );
      await setPreviewSecrets(draftId, filled);
      await refresh();
    },
    [draftId, refresh],
  );

  const clear = useCallback(async () => {
    await clearPreviewSecrets(draftId);
    setKeys([]);
  }, [draftId]);

  return { keys, persistent, save, clear };
}

export type PreviewSecrets = ReturnType<typeof usePreviewSecrets>;
