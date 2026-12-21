import { NextIntlClientProvider } from "next-intl";
import { act, type ComponentProps, createElement, type ReactNode } from "react";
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

type Manifest = ComponentProps<typeof ManifestSection>["plugin"];

function text(
  perms: Partial<Manifest["permissions_summary"]>,
  plugin: Omit<Manifest, "permissions_summary"> = {},
): string {
  container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      createElement(
        Provider,
        { locale: "de", messages: { global, plugins } },
        createElement(ManifestSection, {
          plugin: { ...plugin, permissions_summary: { ...base, ...perms } },
        }),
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
    expect(shown).toContain("Teams");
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

  it("says a web scanner reaches any public host by default (core #3058)", () => {
    expect(
      text({
        network_outbound: ["idaria.ai"],
        network_web_scanner: true,
        network_default_audit_mode: "public-web",
      }),
    ).toContain(plugins.permission.web_scanner_public);
  });

  it("says a web scanner without that default can be opened", () => {
    expect(text({ network_web_scanner: true })).toContain(
      plugins.permission.web_scanner,
    );
  });

  it("shows a model list or event emission even as the only declaration", () => {
    expect(text({ llm_models_allowed: ["class:fast", "my-model"] })).toContain(
      "class:fast, my-model",
    );
    expect(text({ events_emit: true })).toContain(
      plugins.permission.events_emit,
    );
  });

  it("distinguishes MCP requests and server hints from a grant", () => {
    expect(text({ mcp: true })).toContain(plugins.permission.mcp);
    const shown = text({ mcp: true, mcp_servers_hint: ["calendar", "mail"] });
    expect(shown).toContain("einzeln freigeben");
    expect(shown).toContain("calendar, mail");
  });

  it("lists optional prerequisites with version ranges and no grant requirement", () => {
    const shown = text(
      {},
      { optional_requires: ["calendar@^1", "contacts@2"] },
    );
    expect(shown).toContain(plugins.grant.optional_requires);
    expect(shown).toContain("calendar@^1");
    expect(shown).toContain("contacts@2");
  });

  it("shows only the token host per provider and flags configurable URLs", () => {
    const shown = text(
      { acquires_oauth: true },
      {
        oauth_providers: [
          {
            id: "mail",
            token_url:
              "https://user:private@login.example.com:8443/path?key=private#fragment",
          },
          {
            id: "calendar",
            token_url: "https://id.example.org/{tenant}/token",
          },
          { id: "files", token_url: "https://{region}.example.org/token" },
          { id: "legacy", token_url: "invalid private" },
        ],
      },
    );
    expect(shown).toContain("mail gehen an login.example.com:8443");
    expect(shown).toContain("calendar gehen an id.example.org");
    expect(shown).toContain("Teile der URL");
    expect(shown).toContain("files hängt von der Konfiguration ab");
    expect(shown).toContain("legacy ist unbekannt");
    expect(shown).not.toMatch(/user|private|fragment|path|tenant|region/);
  });

  it("keeps the generic OAuth notice for older responses", () => {
    expect(text({ acquires_oauth: true })).toContain(plugins.permission.oauth);
  });

  it("still says none when nothing is declared", () => {
    expect(text({})).toContain(plugins.permission.none);
  });
});
