"use client";

import { Stack } from "@/components/ui";
import { useHasCapability } from "@/lib/admin-capabilities-context";

import { BotsPane } from "./bots-pane";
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
  /** The tab holds nothing but this (a moderator has no bindings). */
  standalone?: boolean;
}) {
  const teams = useHasCapability("teamsProvisioner");
  return (
    <Stack gap={24}>
      {teams && <TeamsTab slug={slug} />}
      <BotsPane slug={slug} standalone={standalone && !teams} />
    </Stack>
  );
}
