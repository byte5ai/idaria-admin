import type { KernelCapabilityDetail, PluginGrantsView } from "@/lib/core/api";

/** Capabilities with their own name and risk text in the catalogue. */
const KNOWN_KERNEL_CAPABILITIES = { "kernel:sandbox": "sandbox" } as const;

export type KnownKernelCapability =
  (typeof KNOWN_KERNEL_CAPABILITIES)[keyof typeof KNOWN_KERNEL_CAPABILITIES];

/** The catalogue key of a capability id, `null` for one this build does not know. */
export function kernelCapabilityKey(id: string): KnownKernelCapability | null {
  return Object.hasOwn(KNOWN_KERNEL_CAPABILITIES, id)
    ? KNOWN_KERNEL_CAPABILITIES[id as keyof typeof KNOWN_KERNEL_CAPABILITIES]
    : null;
}

/**
 * ADR-0407 fields of the grants view. An older kernel sends none of them;
 * that reads as "nothing declared, nothing granted".
 */
export function kernelCapabilityGrants(view: PluginGrantsView): {
  declared: string[];
  granted: string[];
  orphaned: string[];
} {
  return {
    declared: view.declared.kernel_capabilities ?? [],
    granted: view.granted.kernel_capabilities ?? [],
    orphaned: view.orphaned_kernel_capabilities ?? [],
  };
}

/** Name and tools of one capability; the id stands in for a missing name. */
export function kernelCapabilityDetail(
  view: PluginGrantsView,
  id: string,
): KernelCapabilityDetail {
  const detail = view.kernel_capability_details?.find(
    (entry) => entry.id === id,
  );
  return {
    id,
    name: detail?.name || id,
    tools: detail?.tools ?? [],
  };
}
