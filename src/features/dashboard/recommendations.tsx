"use client";

import { useTranslations } from "next-intl";

import {
  Button,
  Hint,
  InlineNotice,
  ListRow,
  Monogram,
  Skeleton,
  Stack,
  Status,
} from "@/components/ui";
import {
  type BusinessCase,
  normalizePluginId,
  PLUGIN_CATEGORIES,
  pluginLabel,
} from "@/lib/core/business-cases";
import { deriveInitials } from "@/lib/core/plugin-initials";
import type { Plugin } from "@/lib/core/store-types";

type Availability =
  "installed" | "update" | "available" | "incompatible" | "missing";

function resolve(id: string, plugins: readonly Plugin[]) {
  const target = normalizePluginId(id);
  const plugin = plugins.find((item) => normalizePluginId(item.id) === target);
  const state = plugin?.install_state;
  const availability: Availability = !plugin
    ? "missing"
    : state === "installed"
      ? "installed"
      : state === "update-available"
        ? "update"
        : state === "incompatible"
          ? "incompatible"
          : "available";
  return { plugin, availability };
}

export function isRecommendationInstalled(
  id: string,
  plugins: readonly Plugin[],
): boolean {
  const { availability } = resolve(id, plugins);
  return availability === "installed" || availability === "update";
}

function requestUrl(title: string, body: string): string {
  const params = new URLSearchParams({ labels: "enhancement", title, body });
  return `https://github.com/byte5ai/omadia/issues/new?${params.toString()}`;
}

function storeHref(id: string, install = false): string {
  const path = `/capabilities/plugins/${encodeURIComponent(id)}`;
  return install ? `${path}/install` : path;
}

function Recommendation({
  id,
  category,
  caseName,
  plugins,
}: {
  id: string;
  category: string;
  caseName: string;
  plugins: readonly Plugin[];
}) {
  const t = useTranslations("dashboard");
  const { plugin, availability } = resolve(id, plugins);
  const name = plugin?.name ?? pluginLabel(id);
  const categoryName = t(`category.${category}`);

  const trailing = {
    installed: <Status tone="ok">{t("plugin.installed")}</Status>,
    update: (
      <>
        <Status tone="neutral">{t("plugin.update")}</Status>
        <Button variant="ghost" size={32} href={storeHref(id)}>
          {t("plugin.in_store")}
        </Button>
      </>
    ),
    available: (
      <>
        <Status tone="rest">{t("plugin.available")}</Status>
        <Button size={32} href={storeHref(id, true)}>
          {t("plugin.install")}
        </Button>
      </>
    ),
    incompatible: (
      <>
        <Status tone="warn">{t("plugin.incompatible")}</Status>
        <Button variant="ghost" size={32} href={storeHref(id)}>
          {t("plugin.in_store")}
        </Button>
      </>
    ),
    missing: (
      <>
        <Status tone="warn">{t("plugin.missing")}</Status>
        <Button variant="ghost" size={32} href="/capabilities/builder">
          {t("plugin.build")}
        </Button>
        <Button
          variant="ghost"
          size={32}
          external
          href={requestUrl(
            `[Plugin request] ${name}`,
            `Business case: ${caseName}\nCategory: ${categoryName}\nPlugin: ${name} (${id})\n\nRequested from the idaria onboarding.`,
          )}
        >
          {t("plugin.request")}
        </Button>
      </>
    ),
  }[availability];

  return (
    <ListRow
      leading={<Monogram size={28}>{deriveInitials(name)}</Monogram>}
      title={name}
      subtitle={categoryName}
      trailing={
        <div className="flex max-w-250 flex-wrap items-center justify-end gap-x-8 gap-y-2">
          {trailing}
        </div>
      }
    />
  );
}

export function Recommendations({
  businessCase,
  plugins,
  catalogFailed,
  loading,
}: {
  businessCase: BusinessCase;
  plugins: readonly Plugin[];
  catalogFailed: boolean;
  loading: boolean;
}) {
  const t = useTranslations("dashboard");
  const caseName = t(`case.${businessCase.id}_name`);
  const ordered = [...businessCase.plugins].sort(
    (a, b) =>
      PLUGIN_CATEGORIES.indexOf(a.category) -
      PLUGIN_CATEGORIES.indexOf(b.category),
  );

  if (catalogFailed) {
    return (
      <InlineNotice tone="warn" title={t("setup.catalog_failed_title")}>
        {t("setup.catalog_failed_body")}
      </InlineNotice>
    );
  }

  return (
    <Stack>
      <span className="text-13 font-medium text-meta">
        {t("setup.recommended_for", { name: caseName })}
      </span>
      {loading ? (
        <Stack gap={8}>
          <Skeleton height={28} />
          <Skeleton height={28} />
          <Skeleton height={28} />
        </Stack>
      ) : (
        <Stack gap={0}>
          {ordered.map((item) => (
            <Recommendation
              key={item.id}
              id={item.id}
              category={item.category}
              caseName={caseName}
              plugins={plugins}
            />
          ))}
        </Stack>
      )}
      {!loading && ordered.length === 0 && <Hint>{t("setup.no_plugins")}</Hint>}
    </Stack>
  );
}
