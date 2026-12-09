/** #2650 (ADR 0441) — kept data of an earlier installation on install. */
import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError, createInstallJob } from "@/lib/core/api";

import {
  confirmInstallRefusal,
  installRefusal,
  isRefusalConfirmed,
} from "./install-confirm";
import { isBlankKeptData, parseKeptDataSummary } from "./install-kept-data";

function refusal(status: number, body: unknown): ApiError {
  return new ApiError(status, "refused", JSON.stringify(body));
}

const KEPT = {
  memory_trees: [
    { path: "/memories/plugins/p/", kind: "plugin_wide" },
    { path: "/memories/agents/a/p/", kind: "agent_scope" },
  ],
  kernel_tables: [
    { name: "plugin_kv", rows: 12, estimated: false },
    { name: "plugin_jobs", rows: 4000, estimated: true },
    { name: "plugin_files", rows: null, estimated: false },
  ],
  object_files: 3,
};

describe("parseKeptDataSummary", () => {
  it("reads trees, tables and files", () => {
    expect(parseKeptDataSummary(KEPT)).toEqual({
      memoryTrees: [
        { path: "/memories/plugins/p/", kind: "plugin_wide" },
        { path: "/memories/agents/a/p/", kind: "agent_scope" },
      ],
      kernelTables: [
        { name: "plugin_kv", rows: 12, estimated: false },
        { name: "plugin_jobs", rows: 4000, estimated: true },
        { name: "plugin_files", rows: null, estimated: false },
      ],
      objectFiles: 3,
    });
  });

  it("drops malformed entries and keeps unknown counts unknown", () => {
    expect(
      parseKeptDataSummary({
        memory_trees: [{ path: "" }, { path: "/x/", kind: "new_kind" }, 7],
        kernel_tables: [{ rows: 1 }, { name: "t", rows: -1, estimated: "y" }],
        object_files: "many",
      }),
    ).toEqual({
      memoryTrees: [{ path: "/x/", kind: null }],
      kernelTables: [{ name: "t", rows: null, estimated: false }],
      objectFiles: null,
    });
  });

  it("is null for a summary that is not an object", () => {
    expect(parseKeptDataSummary(undefined)).toBeNull();
    expect(parseKeptDataSummary([])).toBeNull();
    expect(parseKeptDataSummary("x")).toBeNull();
  });

  it("calls a summary without anything to list blank", () => {
    expect(isBlankKeptData(null)).toBe(true);
    expect(
      isBlankKeptData({ memoryTrees: [], kernelTables: [], objectFiles: 0 }),
    ).toBe(true);
    expect(
      isBlankKeptData({ memoryTrees: [], kernelTables: [], objectFiles: null }),
    ).toBe(false);
  });
});

describe("installRefusal with kept data", () => {
  it("reads the kept-data summary out of the refusal", () => {
    const result = installRefusal(
      refusal(409, {
        code: "install.kept_data",
        message: "kept",
        details: { kept_data: KEPT },
      }),
    );
    expect(result?.kind).toBe("kept_data");
    expect(result?.kind === "kept_data" && result.summary?.objectFiles).toBe(3);
  });

  it("stays confirmable without a readable summary", () => {
    expect(installRefusal(refusal(409, { code: "install.kept_data" }))).toEqual(
      { kind: "kept_data", summary: null },
    );
    expect(
      installRefusal(
        refusal(409, { code: "install.kept_data", details: { kept_data: 1 } }),
      ),
    ).toEqual({ kind: "kept_data", summary: null });
  });

  it("does not treat the unreadable check as a confirmation", () => {
    expect(
      installRefusal(refusal(503, { code: "install.kept_data_unreadable" })),
    ).toBeNull();
  });
});

describe("confirmInstallRefusal", () => {
  const kept = { kind: "kept_data", summary: null } as const;

  it("adopts kept data and keeps an archetype confirmation", () => {
    expect(confirmInstallRefusal(kept, { confirmArchetype: true })).toEqual({
      confirmArchetype: true,
      adoptKeptData: true,
    });
  });

  it("confirms an archetype and keeps an adoption", () => {
    expect(
      confirmInstallRefusal({ kind: "system_module" }, { adoptKeptData: true }),
    ).toEqual({ confirmArchetype: true, adoptKeptData: true });
  });

  it("knows which refusals were already confirmed", () => {
    expect(isRefusalConfirmed(kept, { confirmArchetype: true })).toBe(false);
    expect(isRefusalConfirmed(kept, { adoptKeptData: true })).toBe(true);
    expect(
      isRefusalConfirmed({ kind: "system_module" }, { adoptKeptData: true }),
    ).toBe(false);
  });
});

describe("createInstallJob", () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubFetch(): { body: unknown }[] {
    const calls: { body: unknown }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        calls.push({
          body:
            typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
        });
        return new Response(JSON.stringify({ job: { id: "j" } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }),
    );
    return calls;
  }

  it("sends no body without a confirmation", async () => {
    const calls = stubFetch();
    await createInstallJob("p");
    expect(calls[0]?.body).toBeUndefined();
  });

  it("sends adopt_kept_data alone or with confirm_archetype", async () => {
    const calls = stubFetch();
    await createInstallJob("p", { adoptKeptData: true });
    await createInstallJob("p", {
      adoptKeptData: true,
      confirmArchetype: true,
    });
    expect(calls[0]?.body).toEqual({ adopt_kept_data: true });
    expect(calls[1]?.body).toEqual({
      confirm_archetype: true,
      adopt_kept_data: true,
    });
  });
});
