"use client";

import { useTranslations } from "next-intl";

import { ErrorBlock } from "@/components/ui";
import { ApiError } from "@/lib/core/api";

import {
  offersReload,
  outcomeUnknown,
  type PluginDataErrorCode,
  pluginDataErrorCode,
} from "./plugin-data-model";

/** Code and status for support; never the server's own text. */
function supportLine(error: unknown): string | undefined {
  if (!(error instanceof ApiError)) return undefined;
  return [error.code, `HTTP ${String(error.status)}`]
    .filter(Boolean)
    .join(" · ");
}

/** On a delete, `unavailable` means the known ids could not all be read. */
function textKey(
  code: PluginDataErrorCode | null,
  during: "read" | "delete",
): string {
  if (code === null) return "generic";
  if (code === "unavailable" && during === "delete")
    return "unavailable_delete";
  return code;
}

/**
 * A refusal of the plugin-data routes in the operator's words. The kernel's
 * stable code picks the sentence; an unknown code gets a generic one.
 */
export function PluginDataError({
  error,
  during,
  title,
  onReload,
  onRetry,
}: {
  error: unknown;
  during: "read" | "delete";
  title?: string;
  /** Offered when a fresh preview resolves the refusal. */
  onReload?: () => void;
  onRetry?: () => void;
}) {
  const t = useTranslations("plugin_data");
  const code = pluginDataErrorCode(error);
  const key = textKey(code, during);
  const reload =
    onReload && (offersReload(code) || outcomeUnknown(code))
      ? { label: t("delete.reload"), onClick: onReload }
      : undefined;
  return (
    <ErrorBlock
      error={error}
      {...(title ? { title } : {})}
      what={t(`error.${key}`)}
      todo={t(`todo.${key}`)}
      {...(reload ? { action: reload } : {})}
      {...(onRetry && !reload ? { onRetry } : {})}
      {...(supportLine(error) ? { details: supportLine(error) } : {})}
    />
  );
}
