import { useTranslations } from "next-intl";

import { countReadiness, isInstalled } from "@/lib/core/plugin-counts";
import type { Plugin } from "@/lib/core/store-types";

type Translate = (
  key: string,
  values?: Record<string, string | number>,
) => string;

export type PluginSituation = { context: string; attention?: string };

/** Worst first. Every entry is a `situation.*` message. */
const TROUBLES = [
  "errored",
  "connection_failed",
  "action_needed",
  "config_required",
  "awaiting_llm",
  "migration_needed",
] as const;

type Trouble = (typeof TROUBLES)[number];

function troubleOf(plugin: Plugin): Trouble | null {
  if (!isInstalled(plugin)) return null;
  const state = plugin.readiness?.state;
  if (
    state === "errored" ||
    state === "connection_failed" ||
    state === "config_required" ||
    state === "awaiting_llm"
  ) {
    return state;
  }
  const action = plugin.action_status?.state;
  if (action === "error" || action === "needs_action") return "action_needed";
  return plugin.categories.includes("legacy") ? "migration_needed" : null;
}

/** The installation as a whole. `plugins` must be the unfiltered list. */
export function usePluginSituation(
  plugins: readonly Plugin[] | undefined,
): PluginSituation | undefined {
  const t = useTranslations("plugins");
  if (!plugins) return undefined;
  const { installed, ready } = countReadiness(plugins);
  const worst = TROUBLES.find((trouble) =>
    plugins.some((plugin) => troubleOf(plugin) === trouble),
  );
  const affected = plugins.filter((plugin) => troubleOf(plugin) === worst);
  return {
    context: t("situation.count", { installed, ready }),
    ...(worst
      ? {
          attention: t(`situation.${worst}`, {
            count: affected.length,
            name: affected[0]?.name ?? "",
          }),
        }
      : {}),
  };
}

/** One plugin. `attached` is `undefined` while the agents are unknown. */
export function detailSituation(
  t: Translate,
  {
    plugin,
    attachable,
    attached,
    installBlocked,
  }: {
    plugin: Plugin;
    attachable: boolean;
    attached: number | undefined;
    installBlocked: boolean;
  },
): PluginSituation | undefined {
  if (!isInstalled(plugin)) {
    return {
      context: t("situation.not_installed"),
      ...(installBlocked ? { attention: t("situation.install_blocked") } : {}),
    };
  }
  const trouble = troubleOf(plugin);
  const showAgents = attachable && trouble !== "errored";
  if (showAgents && attached === undefined) return undefined;
  const context = showAgents
    ? t(trouble ? "situation.attached" : "situation.runs_at", {
        count: attached ?? 0,
      })
    : t(trouble ? "situation.installed" : "situation.running");
  if (trouble) {
    return {
      context,
      attention: t(`situation.${trouble}`, { count: 1, name: plugin.name }),
    };
  }
  return plugin.install_state === "update-available" && plugin.available_version
    ? {
        context,
        attention: t("situation.update", {
          version: plugin.available_version,
        }),
      }
    : { context };
}
