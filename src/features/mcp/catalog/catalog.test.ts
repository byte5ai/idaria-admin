import { describe, expect, it } from "vitest";

import {
  type CatalogEntry,
  type CatalogServer,
  grantedTools,
  isCatalogVerified,
  requestedTools,
} from "./catalog-api";
import { resolveMcpDeepLink } from "./deep-link";
import { canGrant, grantComplete, grantPlugin } from "./grant-step";
import { catalogWizardHref } from "./mcp-server-select";
import {
  fieldCatalogId,
  isMcpServerField,
  serversForField,
} from "./plugin-setting";
import { testPassed } from "./test-step";

const ENTRY = {
  catalogId: "pleo",
  source: "catalog",
  testTools: ["list_people", "count_expenses"],
} as unknown as CatalogEntry;

const SERVER = { id: "srv-1" } as CatalogServer;

const GRANTS = {
  declared: { mcp_dependencies: [{ catalog_id: "pleo", tools: ["a", "b"] }] },
  granted: {
    mcp_tools: [{ server_id: "srv-1", catalog_id: "pleo", tools: ["a"] }],
  },
};

describe("catalog entry (ADR 0418)", () => {
  it("is verified only from the vouched catalog with a verified verdict", () => {
    expect(isCatalogVerified(ENTRY, "verified")).toBe(true);
    expect(isCatalogVerified(ENTRY, "mismatch")).toBe(false);
    expect(isCatalogVerified({ source: "registry" }, "verified")).toBe(false);
  });
});

describe("plugin grants with a tool list", () => {
  it("reads requested and granted tools per catalog entry and server", () => {
    expect(requestedTools(GRANTS, "pleo")).toEqual(["a", "b"]);
    expect(requestedTools(GRANTS, "other")).toEqual([]);
    expect(grantedTools(GRANTS, "srv-1")).toEqual(["a"]);
    expect(grantedTools(undefined, "srv-1")).toEqual([]);
  });

  it("is complete only when every requested tool is held", () => {
    expect(grantComplete(ENTRY, SERVER, GRANTS)).toBe(false);
    const all = {
      ...GRANTS,
      granted: {
        mcp_tools: [
          { server_id: "srv-1", catalog_id: "pleo", tools: ["b", "a"] },
        ],
      },
    };
    expect(grantComplete(ENTRY, SERVER, all)).toBe(true);
    expect(grantComplete(ENTRY, SERVER, { declared: {} })).toBe(false);
  });
});

describe("setting type mcp_server", () => {
  const field = { key: "server", type: "mcp_server", catalog_id: "pleo" };

  it("offers only servers of the field's catalog entry", () => {
    expect(isMcpServerField(field)).toBe(true);
    expect(isMcpServerField({ key: "x", type: "string" })).toBe(false);
    expect(fieldCatalogId(field)).toBe("pleo");
    const servers = [
      { id: "1", catalogId: "pleo" },
      { id: "2", catalogId: null },
      { id: "3", catalogId: "candis" },
    ] as CatalogServer[];
    expect(serversForField(field, servers).map((s) => s.id)).toEqual(["1"]);
    expect(serversForField({ key: "y", type: "mcp_server" }, servers)).toEqual(
      [],
    );
  });

  it("links into the wizard, optionally at the sign-in step", () => {
    expect(catalogWizardHref("pleo")).toBe("/capabilities/mcp?connect=pleo");
    expect(catalogWizardHref("pleo", "auth")).toBe(
      "/capabilities/mcp?connect=pleo&step=auth",
    );
  });
});

describe("connection test", () => {
  it("passes when the list was read and every test tool answered", () => {
    const ok = { kind: "ok" } as const;
    expect(
      testPassed(ENTRY, {
        list: ok,
        tools: { list_people: ok, count_expenses: ok },
      }),
    ).toBe(true);
    expect(
      testPassed(ENTRY, {
        list: ok,
        tools: {
          list_people: ok,
          count_expenses: { kind: "failed", status: "error" },
        },
      }),
    ).toBe(false);
    expect(testPassed(ENTRY, { list: { kind: "pending" }, tools: {} })).toBe(
      false,
    );
  });
});

describe("MCP deep links", () => {
  const servers = [
    { id: "srv-pleo", catalogId: "pleo" },
    { id: "srv-own", catalogId: null },
  ] as CatalogServer[];
  const link = (
    connect: string | null,
    server: string | null,
    step: string | null,
  ) => resolveMcpDeepLink({ connect, server, step }, servers);

  it("opens the wizard for a catalog entry", () => {
    expect(link("pleo", null, null)).toEqual({
      catalogId: "pleo",
      atAuth: false,
      serverId: null,
    });
    expect(link("pleo", null, "auth").atAuth).toBe(true);
  });

  it("sends the incident jump of a catalog server to „Anmelden“", () => {
    expect(link(null, "srv-pleo", "auth")).toEqual({
      catalogId: "pleo",
      atAuth: true,
      serverId: null,
    });
  });

  it("opens any other server itself", () => {
    expect(link(null, "srv-own", "auth").serverId).toBe("srv-own");
    expect(link(null, "srv-pleo", null).serverId).toBe("srv-pleo");
    expect(link(null, "gone", "auth")).toEqual({
      catalogId: null,
      atAuth: false,
      serverId: null,
    });
  });
});

describe("grant guard (never send an empty tool list)", () => {
  const WITH_PLUGIN = {
    ...ENTRY,
    plugin: "@idaria/integration-pleo",
  } as CatalogEntry;
  it("cannot grant while the plugin's grants are not loaded", () => {
    expect(canGrant(WITH_PLUGIN, undefined)).toBe(false);
  });
  it("cannot grant when the plugin declares no tool for the entry", () => {
    expect(canGrant(WITH_PLUGIN, { declared: {} })).toBe(false);
    expect(canGrant(WITH_PLUGIN, GRANTS)).toBe(true);
  });
  it("refuses before writing anything", async () => {
    await expect(
      grantPlugin(WITH_PLUGIN, SERVER, { declared: {} }),
    ).rejects.toThrow(/no tool to grant/);
  });
});
