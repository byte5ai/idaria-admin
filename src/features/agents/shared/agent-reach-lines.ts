import type { AgentReachDto } from "@/lib/core/agents";

/**
 * #2423, ADR-0366 — what the reach line says, decided apart from rendering.
 * Every field the middleware added for ADR-0366 is optional: an older
 * middleware sends none and the line reads as before.
 */
export type ReachLine =
  | { kind: "unavailable" }
  | {
      /** The instance default: base modules only, whatever it has stored. */
      kind: "base_only";
      /** Display names of the stored grants it does not use. */
      inactive: string[];
    }
  | {
      kind: "systems";
      count: number;
      total: number;
      reads: number;
      writes: number;
      broad: boolean;
      /** Names of the granted kernel capabilities. */
      capabilities: string[];
    };

export function reachLineOf(reach: AgentReachDto | null): ReachLine {
  if (reach === null) return { kind: "unavailable" };
  if (reach.instance_default === true) {
    return {
      kind: "base_only",
      inactive: (reach.inactive_grants ?? []).map((grant) =>
        grant.tool !== undefined ? `${grant.name}/${grant.tool}` : grant.name,
      ),
    };
  }
  return {
    kind: "systems",
    count: reach.systems.length,
    total: reach.connected_systems,
    reads: reach.systems.filter((system) => system.read).length,
    writes: reach.systems.filter((system) => system.write).length,
    broad: reach.broad,
    capabilities: (reach.kernel_capabilities ?? []).map((cap) => cap.name),
  };
}

/**
 * #2423, ADR-0366 — the agent is the instance default and holds the base
 * modules only: its stored plugin rows are not in effect. `false` on an
 * older middleware, which does not say so.
 */
export function holdsBaseModulesOnly(agent: {
  reach?: AgentReachDto | null;
}): boolean {
  return agent.reach?.instance_default === true;
}
