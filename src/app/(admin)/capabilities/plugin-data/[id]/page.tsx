import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { PluginDataDetail } from "@/features/plugins/plugin-data/plugin-data-detail";
import { decodePluginIdSegment } from "@/lib/core/plugin-id";

type Params = Promise<{ id: string }>;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { id } = await params;
  const t = await getTranslations("plugin_data");
  return { title: decodePluginIdSegment(id) ?? t("page.title") };
}

export default async function PluginDataDetailPage({
  params,
}: {
  params: Params;
}) {
  const { id } = await params;
  const pluginId = decodePluginIdSegment(id);
  if (!pluginId) notFound();
  return <PluginDataDetail key={pluginId} pluginId={pluginId} />;
}
