"use client";

import { useTranslations } from "next-intl";

import { AgentDot, InlineNotice } from "@/components/ui";

import { useShell } from "./shell-context";

export function AutoFixNotice() {
  const t = useTranslations("builder");
  const { autoFix, dismissAutoFix } = useShell();
  if (!autoFix) return null;
  const kind = t(
    autoFix.kind === "build_failed" ? "auto_fix.build" : "auto_fix.smoke",
  );
  if (autoFix.phase === "triggered") {
    const text = t("auto_fix.running", { buildN: autoFix.buildN, kind });
    return (
      <div className="flex items-center gap-10">
        <AgentDot size={18} label={text} />
        <span className="text-13 text-text">{text}</span>
      </div>
    );
  }
  return (
    <InlineNotice
      tone="warn"
      title={t("auto_fix.stopped", {
        count: autoFix.identicalCount ?? 0,
        kind,
      })}
      onDismiss={dismissAutoFix}
      dismissLabel={t("button.dismiss")}
    >
      {t("auto_fix.stopped_body")}
    </InlineNotice>
  );
}
