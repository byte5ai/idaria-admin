import { NextIntlClientProvider } from "next-intl";
import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import type { PluginPermissionsSummary } from "@/lib/core/store-types";

import global from "../../../messages/de/global.json";
import plugins from "../../../messages/de/plugins.json";
import { ManifestSection } from "./plugin-sidebar";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const Provider = NextIntlClientProvider as unknown as (props: {
  locale: string;
  messages: Record<string, unknown>;
  children?: ReactNode;
}) => ReactNode;

const base: PluginPermissionsSummary = {
  memory_reads: [],
  memory_writes: [],
  graph_reads: [],
  graph_writes: [],
  network_outbound: [],
} as unknown as PluginPermissionsSummary;

let container: HTMLDivElement | null = null;

function text(perms: Partial<PluginPermissionsSummary>): string {
  container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      createElement(
        Provider,
        { locale: "de", messages: { global, plugins } },
        createElement(ManifestSection, { perms: { ...base, ...perms } }),
      ),
    );
  });
  return container.textContent ?? "";
}

afterEach(() => {
  container?.remove();
  container = null;
});

describe("ManifestSection", () => {
  it("names directory resolution (ADR 0416)", () => {
    expect(text({ directory_resolve: ["email"] })).toContain(
      "Bestätigt Mail-Adressen gegen das Personenverzeichnis",
    );
  });

  it("names direct messages with channel and reason (ADR 0420)", () => {
    const shown = text({
      direct_messages: { channels: ["teams"], reason: "Belege nachfordern" },
    });
    expect(shown).toContain("Microsoft Teams");
    expect(shown).toContain("„Belege nachfordern“");
  });

  it("names file reads by type (ADR 0415)", () => {
    expect(
      text({
        turn_uploads: {
          media_types: ["application/pdf", "image/jpeg"],
          max_bytes: 10 * 1_048_576,
        },
      }),
    ).toContain("PDF, JPEG, bis 10 MB");
  });

  it("still says none when nothing is declared", () => {
    expect(text({})).toContain(plugins.permission.none);
  });
});
