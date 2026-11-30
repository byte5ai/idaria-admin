"use client";

import { useTranslations } from "next-intl";
import { useCallback } from "react";

import { Button, InlineNotice } from "@/components/ui";
import { parseOperatorAgentErrorCode } from "@/lib/core/agents";
import { parseFacilitatorRefusal } from "@/lib/core/facilitators";

import { useErrorText } from "../shared/use-error-text";
import { archetypePluginNotRunning } from "./agent-errors";

/** `(error) => sentence` for a facilitator refusal, else `null`. */
export function useFacilitatorRefusalText() {
  const t = useTranslations("agent_detail");
  return useCallback(
    (error: unknown): string | null => {
      const plugin = archetypePluginNotRunning(error);
      if (plugin) return t("facilitator.plugin_not_running", { plugin });
      const refusal = parseFacilitatorRefusal(error);
      if (!refusal) return null;
      if (refusal.kind === "contract") {
        return t("facilitator.contract_rejected", {
          count: refusal.issues.length,
        });
      }
      const reason = t(`facilitator.omission.${refusal.omission ?? "unknown"}`);
      return refusal.refusedPlugins.length > 0
        ? t("facilitator.omission_with_plugins", {
            reason,
            plugins: refusal.refusedPlugins.join(", "),
          })
        : reason;
    },
    [t],
  );
}

/**
 * Error text for a write on the detail page: a facilitator refusal, a
 * revision conflict, a known operator-agents code, then the generic sentence.
 * `ApiError.code` prefers the dotted `code` field, so the plain `error` code
 * is read here through `parseOperatorAgentErrorCode`.
 */
export function useAgentErrorText() {
  const t = useTranslations("agent_detail");
  const tOrchestrators = useTranslations("orchestrators");
  const fallback = useErrorText();
  const refusal = useFacilitatorRefusalText();
  return useCallback(
    (error: unknown): string => {
      const refused = refusal(error);
      if (refused !== null) return refused;
      const code = parseOperatorAgentErrorCode(error);
      if (code !== null && t.has(`error.${code}`)) return t(`error.${code}`);
      if (code !== null && tOrchestrators.has(`detail_error.${code}`)) {
        return tOrchestrators(`detail_error.${code}`);
      }
      return fallback(error);
    },
    [t, tOrchestrators, fallback, refusal],
  );
}

/** Someone saved first: say so and offer the stored state. */
export function RevisionConflictNotice({
  onReload,
  busy,
}: {
  onReload: () => void;
  busy?: boolean;
}) {
  const t = useTranslations("agent_detail");
  return (
    <InlineNotice
      tone="warn"
      title={t("conflict.title")}
      actions={
        <Button size={32} loading={busy} onClick={onReload}>
          {t("conflict.reload")}
        </Button>
      }
    >
      {t("conflict.body")}
    </InlineNotice>
  );
}
