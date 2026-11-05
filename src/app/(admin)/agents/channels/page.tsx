import { ChannelsScreen } from "@/features/agents/channels/channels-screen";
import { fetchDisclosurePosture } from "@/lib/core/disclosure";

export const dynamic = "force-dynamic";

export default async function ChannelsPage() {
  const posture = await fetchDisclosurePosture();
  return <ChannelsScreen posture={posture} />;
}
