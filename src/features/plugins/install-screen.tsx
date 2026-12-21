"use client";

import { notFound, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect } from "react";

import {
  Page,
  PageHeader,
  Pane,
  Skeleton,
  SkeletonLines,
} from "@/components/ui";
import { ApiError, getStorePlugin, listStorePlugins } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { InstallFlow } from "./install-flow";
import { usePluginSituation } from "./plugin-situation";
import { SourceErrorBlock } from "./plugin-text";
import { pluginHref } from "./plugins-api";

/** The dialog over a dimmed catalog, as on the board. */
export function InstallScreen({ pluginId }: { pluginId: string }) {
  const t = useTranslations("plugins");
  const router = useRouter();
  const resource = useResource(() => getStorePlugin(pluginId), [pluginId]);
  const detail = resource.data;
  const plugins = useResource(() => listStorePlugins(), []);
  const situation = usePluginSituation(
    plugins.error === undefined ? plugins.data?.items : undefined,
  );
  const back = pluginHref(pluginId);
  const blocked =
    detail !== undefined &&
    (!detail.install_available ||
      detail.plugin.install_state === "installed" ||
      detail.plugin.install_state === "update-available");

  useEffect(() => {
    if (blocked) router.replace(back);
  }, [blocked, back, router]);

  if (resource.error instanceof ApiError && resource.error.status === 404) {
    notFound();
  }

  return (
    <Page>
      <PageHeader
        title={t("title.list")}
        breadcrumbs={[
          { label: t("breadcrumb.capabilities") },
          { label: t("title.list"), href: "/capabilities/plugins" },
        ]}
        situation={situation}
      />
      {resource.error !== undefined && !detail ? (
        <SourceErrorBlock
          title={t("detail.load_failed")}
          error={resource.error}
          onRetry={() => void resource.reload()}
        />
      ) : (
        <>
          <Skeleton height={14} width="60%" />
          <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-16">
            {Array.from({ length: 6 }, (_, index) => (
              <Pane key={index} pad={16}>
                <SkeletonLines />
              </Pane>
            ))}
          </div>
        </>
      )}
      {detail && !blocked && (
        <InstallFlow plugin={detail.plugin} onDone={() => router.push(back)} />
      )}
    </Page>
  );
}
