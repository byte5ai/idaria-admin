"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";

import { paletteOfLight } from "@/components/shell/appearance";
import { readLight } from "@/components/shell/use-appearance";
import { Page, PageHeader, Skeleton } from "@/components/ui";
import { pluginUiEntryPath } from "@/lib/core/plugin-id";

const READY_MESSAGE = "idaria:plugin-ui:ready";
const APPEARANCE_MESSAGE = "idaria:plugin-ui:appearance";

type PluginTheme = "light" | "dark";

type Appearance = {
  theme: PluginTheme;
  palette: string;
  locale: string;
};

function readTheme(): PluginTheme {
  const forced = document.documentElement.getAttribute("data-theme");
  if (forced === "day") return "light";
  if (forced === "night") return "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function isReady(data: unknown) {
  return (
    typeof data === "object" &&
    data !== null &&
    (data as { type?: unknown }).type === READY_MESSAGE
  );
}

/**
 * The frame is same-origin, so the shell sets the appearance on the plugin's
 * document itself (core ADR 0366). A plugin that never reads `?theme=` still
 * follows day and night, and the theme's `light-dark()` values resolve from
 * this `data-theme`.
 */
function applyToDocument(
  frame: HTMLIFrameElement | null,
  appearance: Appearance,
) {
  const root = frame?.contentDocument?.documentElement;
  if (!root) return;
  root.setAttribute("data-theme", appearance.theme);
  root.setAttribute("data-palette", appearance.palette);
  root.setAttribute("lang", appearance.locale);
}

function post(frame: HTMLIFrameElement | null, appearance: Appearance) {
  applyToDocument(frame, appearance);
  frame?.contentWindow?.postMessage(
    { type: APPEARANCE_MESSAGE, ...appearance },
    window.location.origin,
  );
}

/**
 * Hosts the plugin's bundle. A bundle that says `ready` gets every change by
 * message and keeps its state; one that never does follows by reloading.
 */
function PluginFrame({ pluginId, name }: { pluginId: string; name: string }) {
  const t = useTranslations("shell");
  const locale = useLocale();
  const [shell, setShell] = useState<{
    theme: PluginTheme;
    palette: string;
  } | null>(null);
  const [liveSrc, setLiveSrc] = useState<string | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const live = useRef(false);

  useEffect(() => {
    const sync = () =>
      setShell({ theme: readTheme(), palette: paletteOfLight(readLight()) });
    const first = window.setTimeout(sync, 0);
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-light"],
    });
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", sync);
    return () => {
      window.clearTimeout(first);
      observer.disconnect();
      media.removeEventListener("change", sync);
    };
  }, []);

  const appearance = useMemo<Appearance | null>(
    () => (shell ? { ...shell, locale } : null),
    [shell, locale],
  );
  const appearanceRef = useRef(appearance);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const frameWindow = frameRef.current?.contentWindow;
      if (!frameWindow || event.source !== frameWindow) return;
      if (!isReady(event.data)) return;
      if (!live.current) {
        live.current = true;
        // Frozen as it stands: a later change arrives as a message.
        setLiveSrc(frameRef.current?.getAttribute("src") ?? null);
      }
      if (appearanceRef.current) {
        post(frameRef.current, appearanceRef.current);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    appearanceRef.current = appearance;
    if (!appearance) return;
    if (live.current) post(frameRef.current, appearance);
    else applyToDocument(frameRef.current, appearance);
  }, [appearance]);

  // One load in the right appearance instead of two.
  if (!appearance) {
    return <Skeleton height={480} className="rounded-panel" />;
  }

  const src = `${pluginUiEntryPath(pluginId)}?${new URLSearchParams(appearance).toString()}`;
  return (
    <iframe
      ref={frameRef}
      onLoad={() => {
        if (appearanceRef.current) {
          applyToDocument(frameRef.current, appearanceRef.current);
        }
      }}
      src={liveSrc ?? src}
      title={t("plugin_ui.frame_title", { name })}
      sandbox="allow-same-origin allow-scripts allow-forms"
      referrerPolicy="no-referrer"
      className="box-content h-[calc(100dvh-220px)] min-h-480 w-full rounded-panel border border-line bg-surface"
    />
  );
}

export function PluginUiScreen({
  pluginId,
  name,
}: {
  pluginId: string;
  name: string;
}) {
  const t = useTranslations("shell");
  return (
    <Page>
      <PageHeader
        title={name}
        breadcrumbs={[
          { label: t("group.plugins") },
          { label: name, href: `/plugin-ui/${encodeURIComponent(pluginId)}` },
        ]}
        description={t("plugin_ui.disclosure")}
      />
      <PluginFrame pluginId={pluginId} name={name} />
    </Page>
  );
}
