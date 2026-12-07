import type { KernelCapabilityDetail, PluginGrantsView } from "@/lib/core/api";

/** What the operator has ticked in the grants pane. */
export interface GrantSelection {
  sql?: boolean;
  paths: string[];
  capabilities: string[];
  /** A capability switch was changed since the view was loaded. */
  capabilitiesTouched: boolean;
}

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

/** The body of `PUT …/grants`. */
export interface GrantsBody {
  sql?: boolean;
  public_paths?: string[];
  kernel_capabilities?: string[];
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

/** The pane starts from what is actually granted. */
export function selectionOf(view: PluginGrantsView): GrantSelection {
  return {
    ...(view.declared.sql ? { sql: view.granted.sql } : {}),
    paths: [...view.granted.public_paths],
    capabilities: [...kernelCapabilityGrants(view).granted],
    capabilitiesTouched: false,
  };
}

/**
 * The pane's Apply payload. A present list is the complete granted set, so a
 * missing entry is revoked and an orphan is dropped. Paths are sent whenever
 * the plugin declares or holds one. Kernel capabilities are sent only when a
 * switch changed or an orphan is to go: a pane loaded before a revoke in
 * another tab must not grant the capability again.
 */
export function grantsBody(
  view: PluginGrantsView,
  selection: GrantSelection,
): GrantsBody {
  const paths = view.declared.public_paths;
  const capabilities = kernelCapabilityGrants(view);
  const hasPaths = paths.length > 0 || view.orphaned_public_paths.length > 0;
  const hasCapabilities =
    selection.capabilitiesTouched || capabilities.orphaned.length > 0;
  return {
    ...(selection.sql === undefined ? {} : { sql: selection.sql }),
    ...(hasPaths
      ? { public_paths: selection.paths.filter((path) => paths.includes(path)) }
      : {}),
    ...(hasCapabilities
      ? {
          kernel_capabilities: selection.capabilities.filter((id) =>
            capabilities.declared.includes(id),
          ),
        }
      : {}),
  };
}

/**
 * The install step's payload: only the kinds the manifest declares. Nothing
 * is granted at install time, so the ticked capabilities (possibly none)
 * are a complete answer; the kernel refuses a body without any grant.
 */
export function installGrantsBody(
  view: PluginGrantsView,
  answer: { sql: boolean; paths: string[]; capabilities: string[] },
): GrantsBody {
  const declared = kernelCapabilityGrants(view).declared;
  const ticked = answer.capabilities.filter((id) => declared.includes(id));
  return {
    ...(view.declared.sql ? { sql: answer.sql } : {}),
    ...(view.declared.public_paths.length > 0
      ? { public_paths: answer.paths }
      : {}),
    ...(declared.length > 0 ? { kernel_capabilities: ticked } : {}),
  };
}

/** The kernel refuses a grants body that sets nothing. */
export function isEmptyGrantsBody(body: GrantsBody): boolean {
  return Object.keys(body).length === 0;
}

/** `list` with `entry` switched on or off, as a new array. */
export function toggled(
  list: readonly string[],
  entry: string,
  on: boolean,
): string[] {
  const rest = list.filter((item) => item !== entry);
  return on ? [...rest, entry] : rest;
}
