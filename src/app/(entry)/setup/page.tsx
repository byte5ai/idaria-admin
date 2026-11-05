import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { SetupScreen } from "@/features/entry/setup-screen";
import { sanitiseReturnPath } from "@/lib/core/return-path";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("setup");
  return { title: t("title") };
}

export default async function SetupPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  return <SetupScreen returnPath={sanitiseReturnPath(params["return"])} />;
}
