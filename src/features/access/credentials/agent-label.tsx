"use client";

import { useTranslations } from "next-intl";

import { Code } from "@/components/ui";

import type { AgentBinding } from "./agent-binding";

/** The agent a grant or ask is bound to: its name, else its id. */
export function AgentLabel({ binding }: { binding: AgentBinding }) {
  const t = useTranslations("credentials");
  if (binding.kind === "unknown") return null;
  if (binding.kind === "none")
    return <span className="text-meta">{t("agent.none")}</span>;
  return binding.name ? (
    <span title={binding.id}>{binding.name}</span>
  ) : (
    <Code size={12} color="text">
      {binding.id}
    </Code>
  );
}
