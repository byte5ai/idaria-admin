import { getLocale } from "next-intl/server";

import { AgentListScreen } from "@/features/agents/list/agent-list-screen";
import { fetchNavEntries } from "@/lib/core/navigation";

export const dynamic = "force-dynamic";

export default async function AgentsPage() {
  // Never rejects: an unreachable middleware yields no entries.
  const entries = await fetchNavEntries(await getLocale());
  const pluginNav = entries.map(({ pluginId, href, label }) => ({
    pluginId,
    href,
    label,
  }));
  return <AgentListScreen pluginNav={pluginNav} />;
}
