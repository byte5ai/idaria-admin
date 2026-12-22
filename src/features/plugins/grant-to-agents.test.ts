/**
 * Granting on the plugin page: header, status and grant section read one agent
 * list, so they agree right after a grant (#249), and the section points to
 * the readership (#248).
 */
import { createElement } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { button, click, mount, unmount } from "./plugin-data/test-render";
import { PluginDetailScreen } from "./plugin-detail-screen";

const PLUGIN = "@example/reports";
const api = vi.hoisted(() => ({
  getStorePlugin: vi.fn(),
  listAdminAgents: vi.fn(),
  listAgentPluginCatalog: vi.fn(),
  toggleAgentPlugin: vi.fn(),
}));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/core/api", async (original) => ({
  ...(await original<typeof import("@/lib/core/api")>()),
  getStorePlugin: api.getStorePlugin,
}));
vi.mock("@/lib/core/agents", async (original) => ({
  ...(await original<typeof import("@/lib/core/agents")>()),
  listAdminAgents: api.listAdminAgents,
  listAgentPluginCatalog: api.listAgentPluginCatalog,
  toggleAgentPlugin: api.toggleAgentPlugin,
}));
// Panes with their own sources; they do not take part in a grant.
vi.mock("./grants-pane", () => ({ GrantsPane: () => null }));
vi.mock("./access-scopes-pane", async (original) => ({
  ...(await original<typeof import("./access-scopes-pane")>()),
  AccessScopesPane: () => null,
}));
vi.mock("./privacy-mode-pane", () => ({ PrivacyModePane: () => null }));
vi.mock("./readership-pane", () => ({ ReadershipPane: () => null }));
vi.mock("./plugin-sidebar", async (original) => ({
  ...(await original<typeof import("./plugin-sidebar")>()),
  ManifestSection: () => null,
  MetaSection: () => null,
  DeveloperSection: () => null,
}));

const agent = (slug: string, name: string) => ({
  slug,
  name,
  blueprint: "standard",
  plugins: [] as { id: string; enabled: boolean }[],
});
let stored: ReturnType<typeof agent>[];
let page: HTMLElement;

async function open(kind: "tool" | "integration") {
  api.getStorePlugin.mockResolvedValue({
    plugin: {
      id: PLUGIN,
      name: "Berichte",
      kind,
      version: "1.0.0",
      description: "",
      install_state: "installed",
      readiness: { state: "ready", missing_fields: [] },
      categories: [],
      authors: [],
      setup_fields: [],
      permissions_summary: {},
    },
    manifest: {},
    install_available: true,
    blocking_reasons: [],
  });
  page = await mount(createElement(PluginDetailScreen, { pluginId: PLUGIN }));
}

beforeEach(() => {
  stored = [agent("ana", "Ana"), agent("ben", "Ben")];
  api.listAdminAgents.mockImplementation(async () => ({
    agents: structuredClone(stored),
  }));
  api.listAgentPluginCatalog.mockResolvedValue({
    items: [{ id: PLUGIN, capability: true, depends_on: [] }],
  });
  api.toggleAgentPlugin.mockImplementation(async (slug: string) => {
    if (slug === "ben") throw new Error("refused");
    stored
      .find((entry) => entry.slug === slug)!
      .plugins.push({ id: PLUGIN, enabled: true });
    return {};
  });
});

afterEach(() => {
  unmount();
  vi.clearAllMocks();
});

const INTRO = "Die Installation hat Berichte keinem Agenten gegeben.";
const UNASSIGNED = ["Läuft an keinem Agenten.", "Häng es an einen Agenten an"];

async function grantTo(...names: string[]) {
  for (const name of names) {
    const box = [...page.querySelectorAll("label")].find((label) =>
      label.textContent?.includes(name),
    );
    await click(box!);
  }
  await click(button(page, "Für ausgewählte Agenten freigeben"));
}

it("shows the new assignment in header, status and grant section at once", async () => {
  await open("tool");
  for (const text of [INTRO, ...UNASSIGNED]) {
    expect(page.textContent).toContain(text);
  }
  await grantTo("Ana");
  expect(page.textContent).toContain("Freigegeben für Ana.");
  expect(page.textContent).toContain("Läuft an 1 Agenten.");
  expect(page.textContent).toContain("An Ana aktiv.");
  for (const text of [INTRO, ...UNASSIGNED]) {
    expect(page.textContent).not.toContain(text);
  }
});

it("keeps the error of a failed grant next to the one that worked", async () => {
  await open("tool");
  await grantTo("Ana", "Ben");
  expect(page.textContent).toContain("Läuft an 1 Agenten.");
  expect(page.textContent).toContain(
    "Die Freigabe für Ben ist fehlgeschlagen.",
  );
});

it("offers an integration to agents too", async () => {
  await open("integration");
  expect(page.textContent).toContain(INTRO);
  await grantTo("Ana");
  expect(page.textContent).toContain("Freigegeben für Ana.");
  expect(page.textContent).not.toContain(INTRO);
});

it("links from the grant section to the readership", async () => {
  await open("tool");
  const link = page.querySelector('a[href="#readership"]');
  expect(link?.textContent).toContain("Zum Leserkreis");
  expect(page.querySelector("#readership")).not.toBeNull();
});
