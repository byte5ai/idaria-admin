"use client";

import { useTranslations } from "next-intl";

import { ErrorBlock } from "@/components/ui";
import { ApiError } from "@/lib/core/api";

const KNOWN = [
  ["key_active", "key_active"],
  ["invalid_scope", "invalid_scope"],
  ["invalid_expiry", "invalid_expiry"],
  ["invalid_request", "invalid_request"],
  ["not_found", "not_found"],
] as const;

export function apiErrorKey(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  return KNOWN.find(([token]) => error.body.includes(token))?.[1] ?? null;
}

/** Key codes get their own sentence, everything else the generic block. */
export function KeyError({ error }: { error: unknown }) {
  const t = useTranslations("api_keys");
  const key = apiErrorKey(error);
  return key ? (
    <ErrorBlock
      error={error}
      what={t(`api_error.${key}`)}
      todo={t("api_error.todo")}
    />
  ) : (
    <ErrorBlock error={error} />
  );
}
