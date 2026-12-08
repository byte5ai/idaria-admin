import { ApiError } from "@/lib/core/api";
import {
  parsePluginArchetype,
  type PluginArchetype,
} from "@/lib/core/archetypes";

import { parseErrorBody } from "./plugins-api";

/** What the kernel asks the operator to confirm before it creates an install job. */
export type InstallRefusal =
  { kind: "archetype"; archetype: PluginArchetype } | { kind: "system_module" };

/** Why an update of an installed plugin needs a confirmation (#2088). */
export const UPDATE_REASONS = [
  "becomes_archetype",
  "descriptor_changed",
  "moves_database",
  "adds_kernel_capabilities",
  "becomes_system_module",
  /** ADR-0416: newly resolves directory people by mail. */
  "adds_directory",
  /** ADR-0420: newly asks to write to people directly, or on a new channel. */
  "adds_direct_messages",
] as const;

export type UpdateReason = (typeof UPDATE_REASONS)[number];

/**
 * The confirmation a refused install job asks for, `null` for every other
 * error. An archetype refusal without a readable descriptor is not
 * confirmable: the operator could not see what is being confirmed.
 */
export function installRefusal(error: unknown): InstallRefusal | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  const body = parseErrorBody(error);
  if (body?.code === "install.system_module_confirmation_required") {
    return { kind: "system_module" };
  }
  if (body?.code !== "install.archetype_confirmation_required") return null;
  const archetype = parsePluginArchetype(
    (body.details as { archetype?: unknown } | undefined)?.archetype,
  );
  return archetype ? { kind: "archetype", archetype } : null;
}

/**
 * The reasons of a refused update or upload that asks for confirmation;
 * `null` when the error is another one. A reason this build does not know is
 * dropped, an empty list still asks (the confirmation is required either way).
 */
export function updateRefusalReasons(error: unknown): UpdateReason[] | null {
  const refusal = updateRefusal(error);
  if (!refusal) return null;
  const raw = refusal.details?.reasons;
  if (!Array.isArray(raw)) return [];
  return raw.filter((reason): reason is UpdateReason =>
    (UPDATE_REASONS as readonly unknown[]).includes(reason),
  );
}

/** The non-empty strings of a details list; anything else is dropped. */
function stringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (entry): entry is string => typeof entry === "string" && entry !== "",
  );
}

/**
 * ADR-0407: the kernel capabilities a refused update newly asks to run
 * without an agent. Confirming the update grants none of them.
 */
export function updateRefusalKernelCapabilities(error: unknown): string[] {
  return stringList(updateRefusal(error)?.details?.kernel_capabilities);
}

/** What a refused update names beside its reasons. */
export type UpdateRefusalExtras = {
  /** ADR-0407: kernel capabilities newly requested. */
  kernelCapabilities: string[];
  /** ADR-0416: what the new version resolves in the directory (`email`). */
  directoryResolve: string[];
  /** ADR-0420: channel types newly declared for direct messages. */
  directMessageChannels: string[];
};

export const NO_UPDATE_EXTRAS: UpdateRefusalExtras = {
  kernelCapabilities: [],
  directoryResolve: [],
  directMessageChannels: [],
};

export function updateRefusalExtras(error: unknown): UpdateRefusalExtras {
  const details = updateRefusal(error)?.details;
  return {
    kernelCapabilities: stringList(details?.kernel_capabilities),
    directoryResolve: stringList(details?.directory_resolve),
    directMessageChannels: stringList(details?.direct_message_channels),
  };
}

type UpdateRefusalDetails =
  | {
      reasons?: unknown;
      kernel_capabilities?: unknown;
      directory_resolve?: unknown;
      direct_message_channels?: unknown;
    }
  | null
  | undefined;

/** `null` when the error is not an update confirmation refusal. */
function updateRefusal(
  error: unknown,
): { details: UpdateRefusalDetails } | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  const body = parseErrorBody(error);
  if (body?.code !== "package.archetype_confirmation_required") return null;
  return { details: body.details as UpdateRefusalDetails };
}
