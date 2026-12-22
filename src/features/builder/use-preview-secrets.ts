"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  clearPreviewSecrets,
  getPreviewSecretsStatus,
  setPreviewSecrets,
} from "@/lib/core/api";
import type { SetupField } from "@/lib/core/builder-types";

import { fieldLabel } from "./editor/setup-field-text";

/** What the workspace calls the test credential of a setup field. */
export function credentialName(field: SetupField, locale: string): string {
  return fieldLabel(field, locale) || field.key;
}

/** Which test credentials are buffered. Values never come back. */
export function usePreviewSecrets(draftId: string) {
  const [keys, setKeys] = useState<readonly string[]>([]);
  const [persistent, setPersistent] = useState<boolean | null>(null);

  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const run = ++latest.current;
    await getPreviewSecretsStatus(draftId)
      .then((result) => {
        if (run !== latest.current) return result;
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
    await refresh();
  }, [draftId, refresh]);

  /** The server just reported this key as missing, whatever we last read. */
  const forget = useCallback((key: string) => {
    latest.current += 1;
    setKeys((current) => current.filter((entry) => entry !== key));
  }, []);

  return { keys, persistent, refresh, save, clear, forget };
}

export type PreviewSecrets = ReturnType<typeof usePreviewSecrets>;
