import type { InstalledSecretsState } from "@/lib/core/api";
import type { Plugin, PluginSetupField } from "@/lib/core/store-types";

/**
 * Where a system stands on the way to "connected":
 * `install` (the store offers the package), `setup` (installed, its setup is
 * incomplete or was refused), `connected` (installed and ready).
 */
export type ConnectStage = "install" | "setup" | "connected";

const INSTALLED = new Set<Plugin["install_state"]>([
  "installed",
  "update-available",
]);

export function connectStage(plugin: Plugin): ConnectStage {
  if (!INSTALLED.has(plugin.install_state)) return "install";
  const state = plugin.readiness?.state;
  if (state === "not_installed") return "install";
  return state === undefined || state === "ready" ? "connected" : "setup";
}

/** The same question for the state a workforce plan carries. */
export function connectStageOfState(state: string | undefined): ConnectStage {
  if (state === "not_installed") return "install";
  return state === undefined || state === "ready" ? "connected" : "setup";
}

export type ToolAccess = { tool: string; effect: string };

/** Every tool that declares what it does; a tool that writes comes first. */
/**
 * The catalogue row as the kernel sends it: what each tool declares it does
 * (`read`, `write`, …), by tool id; absent when no tool declares one.
 */
export type PluginWithToolEffects = Plugin & {
  tool_side_effects?: Readonly<Record<string, string>>;
};

export function toolAccess(plugin: PluginWithToolEffects): ToolAccess[] {
  return Object.entries(plugin.tool_side_effects ?? {})
    .map(([tool, effect]) => ({ tool, effect }))
    .sort(
      (a, b) =>
        Number(b.effect === "write") - Number(a.effect === "write") ||
        a.tool.localeCompare(b.tool),
    );
}

export type StoredEntry = {
  key: string;
  field: PluginSetupField | undefined;
  /** `null` for a secret: only that it is stored is known, never its value. */
  value: string | null;
  /** A required field or a secret: what the connection itself consists of. */
  essential: boolean;
};

const isSecret = (field: PluginSetupField | undefined): boolean =>
  field?.type === "secret" || field?.type === "oauth";

/**
 * What a system is connected with, as the kernel tells it: the plain setup
 * values, and for secrets only that one is stored. Kernel-owned keys
 * (`_privacy_…`) are no part of the connection.
 */
export function storedEntries(
  state: InstalledSecretsState,
  fields: readonly PluginSetupField[],
): StoredEntry[] {
  const byKey = new Map(fields.map((field) => [field.key, field]));
  const plain = Object.entries(state.config_values ?? {})
    .filter(([key]) => !isSecret(byKey.get(key)))
    .map(([key, value]): StoredEntry => ({
      key,
      field: byKey.get(key),
      value,
      // Required unless the manifest says otherwise, as the kernel reads it.
      essential: byKey.has(key) && byKey.get(key)?.required !== false,
    }));
  const secrets = state.keys
    .filter((key) => byKey.has(key))
    .map((key): StoredEntry => ({
      key,
      field: byKey.get(key),
      value: null,
      essential: true,
    }));
  return [...plain, ...secrets]
    .filter((entry) => !entry.key.startsWith("_"))
    .sort(
      (a, b) =>
        fields.findIndex((field) => field.key === a.key) -
        fields.findIndex((field) => field.key === b.key),
    );
}
