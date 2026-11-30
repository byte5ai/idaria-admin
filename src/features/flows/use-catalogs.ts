"use client";

import {
  getConductorActions,
  getConductorAgents,
  getConductorEventCatalog,
  getConductorRoles,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

export type Catalogs = {
  agents: { slug: string; name: string }[];
  actions: string[];
  events: string[];
  roles: { key: string; label?: string; holders?: string[] }[];
};

/**
 * Catalogs load one by one. A failed one only means free text there.
 * `reload` re-reads them: a role or agent made elsewhere on the page since
 * (the Roles tab) must show up in a dialog opened afterwards.
 */
export function useCatalogs(): Catalogs & { reload: () => void } {
  const agents = useResource(() => getConductorAgents(), []);
  const actions = useResource(() => getConductorActions(), []);
  const events = useResource(() => getConductorEventCatalog(), []);
  const roles = useResource(() => getConductorRoles(), []);
  return {
    agents: (agents.data?.agents ?? []).filter((agent) => agent.slug),
    actions: (actions.data?.actions ?? []).filter(Boolean),
    events: [
      ...new Set([
        ...(events.data?.events ?? []),
        ...(events.data?.endpointEvents ?? []),
      ]),
    ],
    roles: (roles.data?.roles ?? []).filter((role) => role.key),
    reload: () => {
      void agents.reload();
      void actions.reload();
      void events.reload();
      void roles.reload();
    },
  };
}
