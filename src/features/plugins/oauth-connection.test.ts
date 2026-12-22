/**
 * Connecting a plugin: the installation announces it (#256), and both pages the
 * OAuth broker returns to say how it ended (#255, #257).
 */
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import PluginsPage from "@/app/(admin)/capabilities/plugins/page";
import type { InstallSetupField, Plugin } from "@/lib/core/store-types";

import { InstallFlow } from "./install-flow";
import { OAuthResultNotice } from "./oauth-result-notice";
import { installKernel, json, mount, unmount } from "./plugin-data/test-render";
import {
  extractValues,
  initialDraft,
  SetupForm,
  validateDraft,
} from "./setup-form";

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  usePathname: () => "/capabilities/plugins",
  useRouter: () => ({ replace: vi.fn() }),
}));

const FAILED = "Verbindung fehlgeschlagen. Versuch es erneut.";
const SPENT =
  "Dieser Verbindungslink ist abgelaufen oder wurde schon verwendet.";
const AFTER_INSTALL = "Die Verbindung folgt nach der Installation.";

afterEach(unmount);
// jsdom has no modal dialogs.
HTMLDialogElement.prototype.showModal ??= () => undefined;
HTMLDialogElement.prototype.close ??= () => undefined;

describe("the plugin list", () => {
  const open = async (query: Record<string, string | string[]>) => {
    installKernel(() => json({ items: [] }));
    const page = await PluginsPage({
      searchParams: Promise.resolve(query) as Parameters<
        typeof PluginsPage
      >[0]["searchParams"],
    });
    return (await mount(page)).textContent;
  };

  it("says that a connection failed and why", async () => {
    const text = await open({ connected: "error", reason: "bad_state" });
    expect(text).toContain(FAILED);
    expect(text).toContain("Grund: bad_state");
  });

  it("takes the first of repeated parameters and needs no reason", async () => {
    const text = await open({ connected: ["error", "ok"] });
    expect(text).toContain(FAILED);
    expect(text).not.toContain("Grund:");
  });

  it("stays silent without a connection attempt", async () => {
    expect(await open({ reason: "bad_state" })).not.toContain("Verbindung");
  });
});

describe("the result of a connection attempt", () => {
  const show = async (connected: string, reason?: string) =>
    (
      await mount(
        createElement(OAuthResultNotice, {
          connected,
          reason,
          toSettings: "Setup-Felder",
        }),
      )
    ).textContent;

  it("claims no failure for a link that is spent", async () => {
    const text = await show("error", "expired");
    expect(text).toContain(SPENT);
    expect(text).toContain("Setup-Felder");
    expect(text).not.toContain(FAILED);
  });

  it("keeps the other outcomes", async () => {
    expect(await show("ok")).toBe("Verbindung hergestellt.");
    unmount();
    expect(await show("error", "access_denied")).toBe(
      `${FAILED}Grund: access_denied`,
    );
  });
});

describe("the installation form", () => {
  const text: InstallSetupField = {
    key: "client_id",
    type: "string",
    required: true,
    label: { de: "Client-ID" },
  };
  const oauth = (key: string, hidden: boolean): InstallSetupField => ({
    key,
    type: "oauth",
    required: false,
    label: { de: `Konto ${key}` },
    install_hidden: hidden,
  });
  const form = async (fields: InstallSetupField[]) =>
    (
      await mount(
        createElement(SetupForm, {
          fields,
          draft: {},
          files: {},
          errors: {},
          onDraft: () => undefined,
          onFiles: () => undefined,
        }),
      )
    ).textContent ?? "";

  it.each([
    ["one hidden", [oauth("a", true)], []],
    ["one visible", [oauth("a", false)], ["a"]],
    ["two visible", [oauth("a", false), oauth("b", false)], ["a", "b"]],
    ["one of each", [oauth("a", true), oauth("b", false)], ["b"]],
  ])(
    "announces the connection once with %s OAuth field",
    async (_, fields, named) => {
      const content = await form([text, ...fields]);
      expect(content.split(AFTER_INSTALL)).toHaveLength(2);
      expect(content).toContain("Client-ID");
      for (const { key } of fields) {
        expect(content.includes(`Konto ${key}`)).toBe(named.includes(key));
      }
    },
  );

  it("does not announce one for a plugin without OAuth", async () => {
    expect(await form([text])).not.toContain(AFTER_INSTALL);
  });

  it("neither asks for nor sends a field the manifest hides", () => {
    const hidden = { ...text, key: "tenant", install_hidden: true };
    const draft = { ...initialDraft([text, hidden]), client_id: "idaria" };
    expect(Object.keys(draft)).toEqual(["client_id"]);
    expect(validateDraft([text, hidden], draft, {})).toEqual({});
    expect(extractValues([text, hidden], draft)).toEqual({
      client_id: "idaria",
    });
  });

  it("announces it in the dialog when nothing has to be configured", async () => {
    installKernel(({ url }) =>
      url.includes("/install/")
        ? json({
            job: {
              id: "job-1",
              plugin_id: "@example/fleet",
              state: "awaiting_config",
              current_step: "",
              setup_schema: { fields: [oauth("a", true)] },
            },
          })
        : json({ items: [], agents: [] }),
    );
    const plugin = {
      id: "@example/fleet",
      name: "Fleet",
      kind: "integration",
      version: "1.0.0",
      setup_fields: [],
      permissions_summary: {},
    } as unknown as Plugin;
    await mount(
      createElement(InstallFlow, { plugin, onDone: () => undefined }),
    );
    const dialog = document.body.textContent ?? "";
    expect(dialog).toContain("Keine Konfiguration nötig.");
    expect(dialog.split(AFTER_INSTALL)).toHaveLength(2);
  });
});
