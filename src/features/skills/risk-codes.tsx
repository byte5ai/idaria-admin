"use client";

import { useTranslations } from "next-intl";

import { Code } from "@/components/ui";

/** One risk code. Unknown codes stay readable instead of breaking the row. */
export function RiskCode({
  code,
  danger,
}: {
  code: string;
  /** Red instead of amber, for high risk. */
  danger?: boolean;
}) {
  const t = useTranslations("skills");
  const known = t.has(`risk.${code}`);
  return (
    <span title={known ? t(`risk.${code}`) : undefined}>
      <Code
        size={12}
        className={danger ? "text-status-danger" : "text-status-warning"}
      >
        {known ? code : code.replace(/_/g, " ")}
      </Code>
    </span>
  );
}
