import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { McpScreen } from "@/features/mcp/mcp-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("mcp");
  return { title: t("title.page") };
}

export default function McpPage() {
  return <McpScreen />;
}
