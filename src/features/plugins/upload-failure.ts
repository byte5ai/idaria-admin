import { ApiError } from "@/lib/core/api";

import { updateRefusalExtras, updateRefusalReasons } from "./install-confirm";
import { type ErrorBody, parseErrorBody } from "./plugins-api";

export type UploadFlags = {
  allowDowngrade?: boolean;
  confirmBlueprint?: boolean;
};

/** A retry belongs to the same file. A repeated refusal is final. */
export function uploadRetry(error: unknown, given: UploadFlags) {
  if (!(error instanceof ApiError) || error.status !== 409) return;
  if (parseErrorBody(error)?.code === "package.downgrade_blocked") {
    if (given.allowDowngrade) return;
    return {
      kind: "downgrade" as const,
      flags: { ...given, allowDowngrade: true },
    };
  }
  const reasons = updateRefusalReasons(error);
  if (!reasons || given.confirmBlueprint) return;
  return {
    kind: "update" as const,
    flags: { ...given, confirmBlueprint: true },
    reasons,
    extras: updateRefusalExtras(error),
  };
}

type Translate = (key: string, values?: Record<string, string>) => string;

export function uploadFailureText(body: ErrorBody, t: Translate) {
  // Older kernels only include JSON positions and entry paths in the message.
  const message = typeof body.message === "string" ? body.message : "";
  switch (body.code) {
    case "package.package_json_invalid": {
      const match = /\(line (\d+) column (\d+)\)/.exec(message);
      return match
        ? t("upload_error.json_position", { line: match[1], column: match[2] })
        : t("upload_error.json_invalid");
    }
    case "package.entry_unscannable": {
      const entry = /^lifecycle\.entry '([^']+)'/.exec(message)?.[1];
      return t("upload_error.unscannable", {
        entry: entry ?? "lifecycle.entry",
      });
    }
    case "package.ui_arbitrary_tailwind_value":
    case "package.ui_markup": {
      const details = body.details as { offenders?: unknown } | undefined;
      const first = Array.isArray(details?.offenders)
        ? details.offenders[0]
        : null;
      const guidance =
        body.code === "package.ui_markup"
          ? t("upload_error.markup")
          : t("upload_error.tailwind");
      return typeof first?.file === "string" && Number.isInteger(first.line)
        ? `${first.file}:${first.line} — ${guidance}`
        : guidance;
    }
    case "package.migration_failed":
      return t("upload_error.migration_failed");
    case "package.compat_core_invalid": {
      const range = body.params?.compat_core;
      return typeof range === "string"
        ? t("upload_error.invalid_range_value", { range })
        : t("upload_error.invalid_range");
    }
  }
}
