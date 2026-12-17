"use client";

import { Stack } from "@/components/ui";
import { useHasCapability } from "@/lib/operator-capabilities-context";

import { ChannelIdentitiesPane } from "./channel-identities-pane";
import { TeamsTab } from "./teams-tab";

/**
 * The agent's own identities: Teams, and its own bots on other channels.
 * ADR 0398 — the Teams part needs the Microsoft 365 connector; the own bots
 * of other channels stay. Without it nothing here mentions Teams.
 */
export function ChannelsTab({
  slug,
  standalone = false,
}: {
  slug: string;
  /** The tab holds nothing but this (a facilitator has no bindings). */
  standalone?: boolean;
}) {
  const teams = useHasCapability("teamsProvisioner");
  return (
    <Stack gap={24}>
      {teams && <TeamsTab slug={slug} />}
      <ChannelIdentitiesPane slug={slug} standalone={standalone && !teams} />
    </Stack>
  );
}
