"use client";

import { useTranslations } from "next-intl";

import { Code, Hint, SideSection } from "@/components/ui";

/** Where this agent's memory lives. Read-only: the kernel assigns the scopes. */
export function MemoryScopes({ scopes }: { scopes: readonly string[] }) {
  const t = useTranslations("agents");
  return (
    <SideSection title={t("memory_scope.title")}>
      {scopes.length > 0 ? (
        <div className="flex flex-wrap gap-8">
          {scopes.map((scope) => (
            <Code key={scope} size={13}>
              {scope}
            </Code>
          ))}
        </div>
      ) : (
        <Hint>{t("memory_scope.empty")}</Hint>
      )}
    </SideSection>
  );
}
