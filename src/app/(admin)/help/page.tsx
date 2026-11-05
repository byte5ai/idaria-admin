import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { HelpScreen } from "@/features/help/help-screen";
import { APP_VERSION } from "@/lib/core/app-version";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("help");
  return { title: t("title") };
}

export default function HelpPage() {
  return <HelpScreen version={APP_VERSION} />;
}
