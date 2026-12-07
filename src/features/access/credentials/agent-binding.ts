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

/**
 * Why the broker would not serve a live grant because of its agent binding,
 * or `null`. A personal credential is only served under a grant bound to the
 * calling agent; a service credential only under one bound to no agent.
 */
export function grantBindingProblem(
  credentialKind: string,
  binding: AgentBinding,
): "no_agent" | "service_with_agent" | null {
  if (credentialKind === "service")
    return binding.kind === "agent" ? "service_with_agent" : null;
  return binding.kind === "none" ? "no_agent" : null;
}

/** Whether an approval could create a usable grant (ADR-0394). `host` is
 *  `undefined` when the credential could not be loaded. */
export function approvalBlocked(
  binding: AgentBinding,
  host: string | null | undefined,
): "no_agent" | "no_service" | null {
  if (binding.kind === "none") return "no_agent";
  if (host === null) return "no_service";
  return null;
}
