"use client";

import { useTranslations } from "next-intl";

import { Tabs } from "@/components/ui";

export type SkillView = "library" | "lifecycle";

export const SKILLS_PATH = "/capabilities/skills";

export function SkillViewTabs({ view }: { view: SkillView }) {
  const t = useTranslations("skills");
  return (
    <Tabs
      aria-label={t("view.label")}
      value={view}
      items={[
        { value: "library", label: t("view.library"), href: SKILLS_PATH },
        {
          value: "lifecycle",
          label: t("view.lifecycle"),
          href: `${SKILLS_PATH}?view=lifecycle`,
        },
      ]}
    />
  );
}
