"use client";

import { Stack } from "@/components/ui";

import { ChannelIdentitiesPane } from "./channel-identities-pane";
import { TeamsTab } from "./teams-tab";

/** The agent's own identities: Teams, and its own bots on other channels. */
export function ChannelsTab({ slug }: { slug: string }) {
  return (
    <Stack gap={24}>
      <TeamsTab slug={slug} />
      <ChannelIdentitiesPane slug={slug} />
    </Stack>
  );
}
