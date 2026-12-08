import { afterEach, describe, expect, it, vi } from "vitest";

import { reconnectHref } from "./incident-notice";
import { listOpenIncidents, mcpServerOf, readIncident } from "./incidents";

const BASE = {
  id: "inc_1",
  workflowSlug: "belege",
  error: { category: "auth", code: "auth_required", message: null },
};

afterEach(() => vi.unstubAllGlobals());

describe("readIncident (ADR 0419)", () => {
  it("drops malformed incidents and fills defaults", () => {
    expect(readIncident(null)).toBeNull();
    expect(readIncident({ id: "x" })).toBeNull();
    const incident = readIncident(BASE);
    expect(incident?.workflowName).toBe("belege");
    expect(incident?.error.category).toBe("auth");
    expect(incident?.error.rawCategory).toBeNull();
  });

  it("keeps an unknown category visible instead of hiding it in internal", () => {
    const incident = readIncident({
      ...BASE,
      error: { category: "quota" },
    });
    expect(incident?.error.category).toBe("internal");
    expect(incident?.error.rawCategory).toBe("quota");
  });

  it("derives the MCP server from an mcp action", () => {
    const incident = readIncident({ ...BASE, actionId: "mcp:pleo:list" });
    expect(incident?.mcpServerId).toBe("pleo");
    expect(mcpServerOf("mcp:pleo:list")).toBe("pleo");
    expect(mcpServerOf("integration-pleo.read")).toBeNull();
    expect(mcpServerOf("mcp:broken")).toBeNull();
  });
});

describe("reconnectHref", () => {
  const incident = readIncident(BASE)!;

  it("leads to the MCP server only when the incident names one", () => {
    expect(reconnectHref({ ...incident, mcpServerId: "srv 1" })).toBe(
      "/capabilities/mcp?server=srv%201&step=auth",
    );
  });

  it("leads to the plugin of a plugin action, else nowhere", () => {
    expect(
      reconnectHref({
        ...incident,
        mcpServerId: null,
        actionId: "integration-pleo.read",
      }),
    ).toBe("/capabilities/plugins/integration-pleo");
    expect(
      reconnectHref({ ...incident, mcpServerId: null, actionId: null }),
    ).toBeNull();
  });
});

describe("listOpenIncidents", () => {
  const answer = (status: number, body: string) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(body, { status })),
    );

  it("reads a kernel without the route as no incidents", async () => {
    answer(404, "Cannot GET");
    await expect(listOpenIncidents()).resolves.toEqual([]);
  });

  it("does not hide other failures", async () => {
    answer(500, JSON.stringify({ code: "internal" }));
    await expect(listOpenIncidents()).rejects.toMatchObject({ status: 500 });
  });
});
