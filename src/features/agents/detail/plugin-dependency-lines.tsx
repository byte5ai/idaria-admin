"use client";

import { useTranslations } from "next-intl";

import { TextLink } from "@/components/ui";
import type { PluginCatalogEntryDto } from "@/lib/core/agents";
import { listStorePlugins } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import {
  dependencyNeedsAction,
  pluginDependencies,
  type PluginDependency,
} from "./plugin-dependency";

/**
 * What a plugin depends on, said for the instance: the kernel resolves the
 * parent's service for every installed plugin, so a parent that is installed
 * and connected is a fact, not a warning, whether the agent holds it or not.
 */
export function PluginDependencyLines({
  dependencies,
  disabled,
  onConnect,
  calmLink,
}: {
  dependencies: readonly PluginDependency[];
  disabled: boolean;
  onConnect: (id: string) => void;
  /** A link beside a parent that needs nothing, where going there helps. */
  calmLink?: string;
}) {
  const t = useTranslations("agents");
  return (
    <>
      {dependencies.map((dependency) =>
        dependencyNeedsAction(dependency) ? (
          <span
            key={dependency.id}
            className="flex flex-wrap items-center gap-x-6 text-status-warning"
          >
            {t(`plugin.dependency.${dependency.stage}`, {
              parent: dependency.name,
            })}
            <TextLink
              onClick={() => onConnect(dependency.id)}
              disabled={disabled}
            >
              {t("plugin.dependency.connect")}
            </TextLink>
          </span>
        ) : (
          <span
            key={dependency.id}
            title={t("plugin.dependency.tooltip")}
            className="flex flex-wrap items-center gap-x-6"
          >
            {t(`plugin.dependency.${dependency.stage}`, {
              parent: dependency.name,
            })}
            {calmLink && (
              <TextLink
                onClick={() => onConnect(dependency.id)}
                disabled={disabled}
              >
                {calmLink}
              </TextLink>
            )}
          </span>
        ),
      )}
    </>
  );
}

/**
 * The same lines for one plugin, for a place that holds the assignment
 * catalogue but not the store: reads the store's readiness itself.
 */
export function PluginDependencyStatus({
  pluginId,
  catalog,
  onConnect,
}: {
  pluginId: string;
  catalog: readonly PluginCatalogEntryDto[];
  onConnect: (id: string) => void;
}) {
  const store = useResource(() => listStorePlugins(), []);
  const dependsOn =
    catalog.find((entry) => entry.id === pluginId)?.depends_on ?? [];
  if (dependsOn.length === 0) return null;
  const dependencies = pluginDependencies(
    dependsOn,
    new Map(catalog.map((entry) => [entry.id, entry])),
    store.data
      ? new Map(store.data.items.map((item) => [item.id, item]))
      : null,
  );
  return (
    <span className="flex flex-col gap-4 text-12 text-meta">
      <PluginDependencyLines
        dependencies={dependencies}
        disabled={false}
        onConnect={onConnect}
      />
    </span>
  );
}
