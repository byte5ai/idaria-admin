import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { SkillsScreen } from "@/features/skills/skills-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("skills");
  return { title: t("title.page") };
}

export default function SkillsPage() {
  return <SkillsScreen />;
}
