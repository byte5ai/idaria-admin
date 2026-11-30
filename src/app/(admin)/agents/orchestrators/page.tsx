import { getLocale } from "next-intl/server";

import { OrchestratorsScreen } from "@/features/agents/orchestrators/orchestrators-screen";
import { fetchNavEntries } from "@/lib/core/navigation";

export const dynamic = "force-dynamic";

export default async function OrchestratorsPage() {
  // Never rejects: an unreachable middleware yields no entries.
  const entries = await fetchNavEntries(await getLocale());
  const pluginNav = entries.map(({ pluginId, href, label }) => ({
    pluginId,
    href,
    label,
  }));
  return <OrchestratorsScreen pluginNav={pluginNav} />;
}
