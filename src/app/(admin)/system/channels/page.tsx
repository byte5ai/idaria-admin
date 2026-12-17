import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { ChannelSetupScreen } from "@/features/channels/channel-setup-screen";
import { fetchDisclosurePosture } from "@/lib/core/disclosure";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("channel_setup");
  return { title: t("page.title") };
}

export default async function ChannelSetupPage() {
  return <ChannelSetupScreen posture={await fetchDisclosurePosture()} />;
}
