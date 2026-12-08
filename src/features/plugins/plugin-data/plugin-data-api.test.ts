/** #2574 (ADR 0425, D2) — the client of the three plugin-data routes. */
import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/core/api";

import {
  deletePluginData,
  getPluginData,
  listPluginData,
  previewUrl,
} from "./plugin-data-api";

type Call = { url: string; init: RequestInit | undefined };

function stubFetch(status: number, payload: unknown): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify(payload), {
        status,
        headers: { "content-type": "application/json" },
      });
    }),
  );
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("previewUrl", () => {
  it("encodes a scoped id and leaves out an empty selection", () => {
    expect(previewUrl("@idaria/teams", [])).toBe(
      "/bot-api/v1/admin/runtime/plugin-data/%40idaria%2Fteams",
    );
  });

  it("sends the selection sorted and without duplicates", () => {
    expect(previewUrl("p", ["plg_p_b", "plg_p_a", "plg_p_b"])).toBe(
      "/bot-api/v1/admin/runtime/plugin-data/p?include=plg_p_a%2Cplg_p_b",
    );
  });
});

describe("plugin-data requests", () => {
  it("lists the leftovers", async () => {
    const calls = stubFetch(200, { plugins: [], unknown_namespaces: [] });
    await expect(listPluginData()).resolves.toEqual({
      plugins: [],
      unknown_namespaces: [],
    });
    expect(calls[0]?.url).toBe("/bot-api/v1/admin/runtime/plugin-data");
    expect(calls[0]?.init?.method).toBe("GET");
  });

  it("reads the preview of a selection", async () => {
    const calls = stubFetch(200, { inventory: {}, previewToken: "tok" });
    await getPluginData("p", ["plg_p_x"]);
    expect(calls[0]?.url).toBe(
      "/bot-api/v1/admin/runtime/plugin-data/p?include=plg_p_x",
    );
  });

  it("deletes with the typed id, the token and the selection", async () => {
    const calls = stubFetch(200, { plugin_id: "p" });
    await deletePluginData("p", {
      confirm: "p",
      previewToken: "tok",
      include: ["plg_p_b", "plg_p_a"],
    });
    expect(calls[0]?.url).toBe("/bot-api/v1/admin/runtime/plugin-data/p");
    expect(calls[0]?.init?.method).toBe("DELETE");
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({
      confirm: "p",
      previewToken: "tok",
      include: ["plg_p_a", "plg_p_b"],
    });
  });

  it("throws an ApiError carrying the stable code", async () => {
    stubFetch(409, {
      code: "plugin_data.inventory_changed",
      message: "server text",
    });
    const error = await deletePluginData("p", {
      confirm: "p",
      previewToken: "tok",
      include: [],
    }).catch((cause: unknown) => cause);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe("plugin_data.inventory_changed");
    expect((error as ApiError).status).toBe(409);
  });
});
