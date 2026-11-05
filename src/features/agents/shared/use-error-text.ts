"use client";

import { useTranslations } from "next-intl";
import { useCallback } from "react";

import { ApiError } from "@/lib/core/api";
import { serverErrorMessage } from "@/lib/core/api-error-message";

/**
 * Maps a failed call to a localized sentence. Known machine codes win, the
 * server's explanation comes next, the raw body never reaches the headline.
 */
export function useErrorText(
  prefix = "detail_error",
  namespace = "orchestrators",
) {
  const t = useTranslations(namespace);
  return useCallback(
    (error: unknown): string => {
      const code = error instanceof ApiError ? error.code : null;
      if (code !== null && t.has(`${prefix}.${code}`)) {
        return t(`${prefix}.${code}`);
      }
      return t(`${prefix}.unknown`, {
        detail:
          serverErrorMessage(error) ??
          (error instanceof Error ? error.message : String(error)),
      });
    },
    [t, prefix],
  );
}

/** The error code of a failed call, or `null`. */
export function errorCodeOf(error: unknown): string | null {
  return error instanceof ApiError ? error.code : null;
}

/** Catalogue keys of `lib/core` are camelCase; ours are snake_case. */
export function snakeKey(key: string): string {
  return key.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
}
