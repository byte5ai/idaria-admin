import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { DraftListScreen } from "@/features/builder/draft-list-screen";
import { parseDraftScope } from "@/features/builder/draft-scope";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("builder");
  return { title: t("title.list") };
}

export default async function BuilderPage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string | string[] }>;
}) {
  const { scope } = await searchParams;
  return <DraftListScreen scope={parseDraftScope(scope)} />;
}
