import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { InstallScreen } from "@/features/plugins/install-screen";
import { decodePluginIdSegment } from "@/lib/core/plugin-id";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("plugins");
  return { title: t("title.install") };
}

export default async function PluginInstallPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const pluginId = decodePluginIdSegment(id);
  if (!pluginId) notFound();
  return <InstallScreen pluginId={pluginId} />;
}
