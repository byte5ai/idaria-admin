/**
 * ADR-0394 (Core) — a credential ask names the agent the credential would be
 * used through, and the grant an approval creates is bound to that agent.
 * These helpers read the binding from the kernel's DTOs; a kernel that
 * predates it sends no field at all, which is not the same as "no agent".
 */

export type AgentBinding =
  /** The kernel does not report a binding (older kernel). */
  | { readonly kind: "unknown" }
  /** The kernel reports that there is no agent. */
  | { readonly kind: "none" }
  /** Bound to this agent; `name` is absent when it cannot be resolved. */
  | { readonly kind: "agent"; readonly id: string; readonly name?: string };

export function agentBinding(
  agentId: string | null | undefined,
  name?: string | null,
): AgentBinding {
  if (agentId === undefined) return { kind: "unknown" };
  if (agentId === null || agentId.trim().length === 0) return { kind: "none" };
  const label = name?.trim();
  return label
    ? { kind: "agent", id: agentId, name: label }
    : { kind: "agent", id: agentId };
}
