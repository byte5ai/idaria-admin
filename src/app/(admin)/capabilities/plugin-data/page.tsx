import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PluginDataScreen } from "@/features/plugins/plugin-data/plugin-data-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("plugin_data");
  return { title: t("page.title") };
}

export default function PluginDataPage() {
  return <PluginDataScreen />;
}
