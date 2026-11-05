import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { cache } from "react";

import { PluginUiScreen } from "@/features/plugin-ui/plugin-ui-screen";
import { fetchNavEntries, pluginUiNavLabel } from "@/lib/core/navigation";
import { decodePluginIdSegment } from "@/lib/core/plugin-id";
import { pluginUiBundleMayExist } from "@/lib/core/plugin-ui-bundle";

type Params = Promise<{ pluginId: string }>;

/** The name the navigation shows, or the id without an entry. */
const pluginName = cache(async (pluginId: string) => {
  const entries = await fetchNavEntries(await getLocale());
  return pluginUiNavLabel(entries, pluginId) ?? pluginId;
});

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const pluginId = decodePluginIdSegment((await params).pluginId);
  if (pluginId === null || !(await pluginUiBundleMayExist(pluginId))) return {};
  const t = await getTranslations("shell");
  return {
    title: t("plugin_ui.meta_title", { name: await pluginName(pluginId) }),
  };
}

export default async function PluginUiPage({ params }: { params: Params }) {
  // Next passes the segment still encoded; the id is checked after decoding,
  // so a bad value never reaches a fetch or the frame.
  const pluginId = decodePluginIdSegment((await params).pluginId);
  if (pluginId === null) notFound();
  if (!(await pluginUiBundleMayExist(pluginId))) notFound();

  return (
    <PluginUiScreen
      key={pluginId}
      pluginId={pluginId}
      name={await pluginName(pluginId)}
    />
  );
}
