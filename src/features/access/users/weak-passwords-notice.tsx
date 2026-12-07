"use client";

import { useTranslations } from "next-intl";

import { InlineNotice } from "@/components/ui";

import type { PasswordPolicy } from "../../shared/password-policy";

/**
 * The relaxed-policy warning where passwords are set. The shell card leaves
 * this page to it, as it leaves the dev master key to the platform page.
 */
export function WeakPasswordsNotice({ policy }: { policy: PasswordPolicy }) {
  const t = useTranslations("session");
  return (
    <InlineNotice tone="warn" title={t("weak_passwords.title")}>
      {t("weak_passwords.body", {
        min: policy.min_length,
        source: policy.modeSource ?? "unknown",
      })}
    </InlineNotice>
  );
}
