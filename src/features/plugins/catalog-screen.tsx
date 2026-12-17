"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";

import {
  Button,
  EmptyState,
  ErrorBlock,
  InlineNotice,
  Page,
  PageHeader,
  Pane,
  Row,
  SearchInput,
  Segmented,
  SkeletonLines,
  Spacer,
  Stack,
  TextLink,
} from "@/components/ui";
import { useAppVersion } from "@/lib/app-version-context";
import { listProfiles, listStorePlugins } from "@/lib/core/api";
import { UNKNOWN_VERSION } from "@/lib/core/app-version";
import {
  countReadiness,
  isOperatorInstalled,
  type StoreTab,
  storeTab,
} from "@/lib/core/plugin-counts";
import { deriveInitialsForSet } from "@/lib/core/plugin-initials";
import { registryErrorKey } from "@/lib/core/registry-errors";
import type { PluginKind, RegistrySourceStatus } from "@/lib/core/store-types";
import { useResource } from "@/lib/use-resource";

import {
  type KindFilter,
  KINDS,
  MAX_QUERY,
  parseQuery,
  SOURCES,
} from "./catalog-params";
import { PackagelessEntries } from "./packageless-entries";
import { PluginCard } from "./plugin-card";
import { PLUGIN_DATA_PATH } from "./plugin-data/plugin-data-paths";
import { usePluginSituation } from "./plugin-situation";
import { TechnicalDetail } from "./plugin-text";
import { ProfileModal } from "./profile-modal";
import { UploadModal } from "./upload-modal";

const DISMISSED_KEY = "plugins-profiles-dismissed";

function readDismissed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

function storeDismissed(): void {
  try {
    window.sessionStorage.setItem(DISMISSED_KEY, "1");
  } catch {
    // Without storage the dialog simply returns on the next visit.
  }
}

function catalogHref(
  pathname: string,
  source: StoreTab,
  kind: KindFilter,
  query: string,
): string {
  const params = new URLSearchParams();
  if (source !== "hub") params.set("source", source);
  if (kind !== "all") params.set("kind", kind);
  if (query) params.set("q", query);
  const suffix = params.toString();
  return suffix ? `${pathname}?${suffix}` : pathname;
}

function RegistryNotices({
  failed,
  healthy,
}: {
  failed: readonly RegistrySourceStatus[];
  healthy: readonly RegistrySourceStatus[];
}) {
  const t = useTranslations("plugins");
  return (
    <>
      {failed.map((registry) => (
        <InlineNotice
          key={registry.name}
          tone="warn"
          title={t("catalog.registry_failed", { name: registry.name })}
          actions={
            <TextLink href="/system/registries" icon="arrow-right">
              {t("catalog.registries_manage")}
            </TextLink>
          }
        >
          <Stack gap={4}>
            <span>
              {t(
                `catalog.registry_error_${registryErrorKey(registry.error?.code)}`,
              )}
              {healthy.length > 0
                ? ` ${t("catalog.registry_rest_complete", {
                    names: healthy.map((entry) => entry.name).join(", "),
                  })}`
                : ""}
            </span>
            {registry.error?.message && (
              <TechnicalDetail>{registry.error.message}</TechnicalDetail>
            )}
          </Stack>
        </InlineNotice>
      ))}
    </>
  );
}

function CatalogSkeleton() {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-16">
      {Array.from({ length: 6 }, (_, index) => (
        <Pane key={index} pad={16}>
          <SkeletonLines />
        </Pane>
      ))}
    </div>
  );
}

export function CatalogScreen({
  source: requested,
  kind,
  query,
  highlight,
}: {
  source: StoreTab | undefined;
  kind: KindFilter;
  query: string;
  highlight: string | undefined;
}) {
  const t = useTranslations("plugins");
  const appVersion = useAppVersion();
  const router = useRouter();
  const pathname = usePathname();
  // The search filters on the server, the situation line must not follow it.
  const all = useResource(() => listStorePlugins(), []);
  const found = useResource(
    () =>
      query ? listStorePlugins({ search: query }) : Promise.resolve(undefined),
    [query],
  );
  const catalog =
    query && (found.data || found.error !== undefined) ? found : all;
  const situation = usePluginSituation(
    all.error === undefined ? all.data?.items : undefined,
  );
  const profiles = useResource(
    () =>
      listProfiles()
        .then((response) => response.items ?? [])
        .catch(() => []),
    [],
  );
  const [text, setText] = useState(query);
  const [seenQuery, setSeenQuery] = useState(query);
  if (seenQuery !== query) {
    setSeenQuery(query);
    if (text.trim() !== query) setText(query);
  }
  const [uploading, setUploading] = useState(false);
  const [dismissed, setDismissed] = useState(readDismissed);
  const [profilesOpen, setProfilesOpen] = useState(false);
  const scrolled = useRef(false);

  const plugins = useMemo(() => catalog.data?.items ?? [], [catalog.data]);
  const registries = catalog.data?.registries ?? [];
  const target = highlight
    ? plugins.find((plugin) => plugin.id === highlight)
    : undefined;
  const source = requested ?? (target ? storeTab(target) : "hub");

  useEffect(() => {
    if (text.trim() === query) return;
    const timer = window.setTimeout(() => {
      router.replace(catalogHref(pathname, source, kind, parseQuery(text)));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [text, query, router, pathname, source, kind]);

  useEffect(() => {
    if (!target || scrolled.current) return;
    scrolled.current = true;
    document.getElementById("highlighted-plugin")?.scrollIntoView({
      block: "center",
    });
  }, [target, source]);

  const tabs = useMemo(() => {
    const result: Record<StoreTab, typeof plugins> = {
      hub: [],
      local: [],
      installed: [],
    };
    for (const plugin of plugins) result[storeTab(plugin)].push(plugin);
    return result;
  }, [plugins]);

  const scoped = tabs[source];
  const visible =
    kind === "all" ? scoped : scoped.filter((plugin) => plugin.kind === kind);
  const counts = useMemo(() => {
    const result: Partial<Record<PluginKind, number>> = {};
    for (const plugin of scoped) {
      result[plugin.kind] = (result[plugin.kind] ?? 0) + 1;
    }
    return result;
  }, [scoped]);
  const initials = useMemo(
    () => deriveInitialsForSet(plugins.map((plugin) => plugin.name)),
    [plugins],
  );
  const readiness = countReadiness(tabs.installed);
  const failed = registries.filter((registry) => !registry.ok);
  const healthy = registries.filter((registry) => registry.ok);

  const goSource = (next: StoreTab) =>
    router.replace(catalogHref(pathname, next, "all", query));
  const goKind = (next: KindFilter) =>
    router.replace(catalogHref(pathname, source, next, query));
  const clearSearch = () => {
    setText("");
    router.replace(catalogHref(pathname, source, kind, ""));
  };
  const reload = () => {
    void all.reload();
    if (query) void found.reload();
  };

  const offerProfiles =
    !dismissed &&
    Boolean(catalog.data) &&
    catalog.error === undefined &&
    (profiles.data ?? []).length > 0 &&
    !plugins.some(isOperatorInstalled);

  const hubEmpty = (): ReactNode => {
    if (registries.length === 0) {
      return (
        <EmptyState
          title={t("empty.hub_title")}
          message={t("empty.hub_none")}
          action={
            <Row gap={14}>
              <TextLink href="/system/registries" icon="arrow-right">
                {t("catalog.registries_manage")}
              </TextLink>
              <TextLink onClick={() => goSource("local")} icon="arrow-right">
                {t("empty.to_local")}
              </TextLink>
            </Row>
          }
        />
      );
    }
    if (failed.length === registries.length) {
      return (
        <EmptyState
          title={t("empty.hub_failed_title")}
          message={t("empty.hub_failed")}
          action={
            <TextLink href="/system/registries" icon="arrow-right">
              {t("catalog.registries_manage")}
            </TextLink>
          }
        />
      );
    }
    return (
      <EmptyState
        title={t("empty.hub_title")}
        message={t("empty.hub_nothing")}
        action={
          <TextLink onClick={() => goSource("local")} icon="arrow-right">
            {t("empty.to_local")}
          </TextLink>
        }
      />
    );
  };

  const empty = (): ReactNode => {
    if (query) {
      return (
        <EmptyState
          message={t("empty.search", { query })}
          hint={t("empty.search_hint")}
          action={
            <TextLink onClick={clearSearch} icon="undo">
              {t("catalog.search_clear")}
            </TextLink>
          }
        />
      );
    }
    if (kind !== "all") {
      return (
        <EmptyState
          message={t("empty.kind", { kind: t(`kind.${kind}`) })}
          hint={t("empty.kind_hint")}
        />
      );
    }
    if (source === "installed") {
      return (
        <EmptyState
          message={t("empty.installed")}
          action={
            <Row gap={14}>
              <TextLink onClick={() => goSource("hub")} icon="arrow-right">
                {t("empty.to_hub")}
              </TextLink>
              <TextLink onClick={() => goSource("local")} icon="arrow-right">
                {t("empty.to_local")}
              </TextLink>
            </Row>
          }
        />
      );
    }
    if (source === "local") {
      return (
        <EmptyState
          message={t("empty.local")}
          hint={t("empty.local_hint")}
          action={
            <TextLink onClick={() => setUploading(true)} icon="upload">
              {t("catalog.upload")}
            </TextLink>
          }
        />
      );
    }
    return hubEmpty();
  };

  return (
    <Page>
      <PageHeader
        title={t("title.list")}
        breadcrumbs={[
          { label: t("breadcrumb.capabilities") },
          { label: t("title.list"), href: "/capabilities/plugins" },
        ]}
        situation={situation}
        description={t("catalog.description")}
        actions={
          <>
            <Button variant="ghost" href={PLUGIN_DATA_PATH}>
              {t("catalog.plugin_data")}
            </Button>
            <Button variant="ghost" icon="box" href="/system/registries">
              {t("catalog.registries")}
            </Button>
            <Button
              icon="upload"
              onClick={() => {
                if (source !== "local") goSource("local");
                setUploading(true);
              }}
            >
              {t("catalog.upload")}
            </Button>
          </>
        }
      />
      <Row gap={14}>
        <Segmented
          aria-label={t("catalog.source_label")}
          value={source}
          onChange={goSource}
          options={SOURCES.map((value) => ({
            value,
            label: t(`source.${value}`),
            count: catalog.data ? tabs[value].length : undefined,
          }))}
        />
        {source === "installed" && readiness.installed > 0 && (
          <span className="text-13 leading-[1.45] text-meta">
            {t("catalog.installed_ready", {
              ready: readiness.ready,
              total: readiness.installed,
            })}
          </span>
        )}
        <Spacer />
        <SearchInput
          label={t("catalog.search")}
          className="w-300"
          maxLength={MAX_QUERY}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        {query && (
          <TextLink onClick={clearSearch} icon="undo">
            {t("catalog.search_clear")}
          </TextLink>
        )}
      </Row>
      <Row gap={8}>
        <Segmented
          aria-label={t("catalog.kind_label")}
          value={kind}
          onChange={goKind}
          options={KINDS.filter(
            (value) =>
              value === "all" || value === kind || (counts[value] ?? 0) > 0,
          ).map((value) => ({
            value,
            label: t(`kind.${value}`),
            count: catalog.data
              ? value === "all"
                ? scoped.length
                : (counts[value] ?? 0)
              : undefined,
          }))}
        />
      </Row>
      {offerProfiles && (
        <InlineNotice
          tone="info"
          title={t("profile.offer")}
          actions={
            <Button size={32} onClick={() => setProfilesOpen(true)}>
              {t("profile.title")}
            </Button>
          }
          onDismiss={() => {
            setDismissed(true);
            storeDismissed();
          }}
          dismissLabel={t("profile.dismiss")}
        />
      )}
      {source === "installed" && <PackagelessEntries />}
      {source === "hub" && !catalog.error && failed.length > 0 && (
        <RegistryNotices failed={failed} healthy={healthy} />
      )}
      {catalog.error !== undefined && !catalog.data ? (
        <ErrorBlock
          title={t("catalog.load_failed")}
          error={catalog.error}
          todo={t("catalog.load_failed_todo")}
          onRetry={reload}
        />
      ) : !catalog.data ? (
        <CatalogSkeleton />
      ) : visible.length === 0 ? (
        empty()
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-16">
          {visible.map((plugin) => (
            <PluginCard
              key={plugin.id}
              plugin={plugin}
              initials={initials.get(plugin.name) ?? "??"}
              highlighted={plugin.id === highlight}
            />
          ))}
        </div>
      )}
      <span className="text-13 leading-[1.45] text-meta">
        {appVersion === UNKNOWN_VERSION
          ? t("catalog.footer_no_version")
          : t("catalog.footer", { version: appVersion })}
      </span>
      {uploading && (
        <UploadModal onClose={() => setUploading(false)} onUploaded={reload} />
      )}
      {profilesOpen && (
        <ProfileModal
          profiles={profiles.data ?? []}
          onClose={() => setProfilesOpen(false)}
          onApplied={reload}
        />
      )}
    </Page>
  );
}
