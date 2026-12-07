import { describe, expect, it } from "vitest";

import type { PluginGrantsView } from "@/lib/core/api";

import {
  grantsBody,
  installGrantsBody,
  isEmptyGrantsBody,
  kernelCapabilityDetail,
  kernelCapabilityGrants,
  kernelCapabilityKey,
  selectionOf,
  toggled,
} from "./grant-selection";

function view(patch: Partial<PluginGrantsView> = {}): PluginGrantsView {
  return {
    id: "acme.tool",
    declared: { sql: null, public_paths: [], optional_requires: [] },
    granted: { sql: false, sql_ledger: null, public_paths: [] },
    state: "active",
    missing: [],
    orphaned_public_paths: [],
    last_activation_error: null,
    last_activation_error_at: null,
    ...patch,
  };
}

const sandbox = view({
  declared: {
    sql: null,
    public_paths: [],
    optional_requires: [],
    kernel_capabilities: ["kernel:sandbox"],
  },
  granted: {
    sql: false,
    sql_ledger: null,
    public_paths: [],
    kernel_capabilities: ["kernel:sandbox"],
  },
  kernel_capability_details: [
    { id: "kernel:sandbox", name: "Sandbox", tools: ["execute"] },
  ],
});

describe("kernelCapabilityGrants", () => {
  it("reads an older kernel without the fields as empty", () => {
    expect(kernelCapabilityGrants(view())).toEqual({
      declared: [],
      granted: [],
      orphaned: [],
    });
  });
});

describe("kernelCapabilityDetail", () => {
  it("uses the kernel's name and tools", () => {
    expect(kernelCapabilityDetail(sandbox, "kernel:sandbox")).toEqual({
      id: "kernel:sandbox",
      name: "Sandbox",
      tools: ["execute"],
    });
  });

  it("falls back to the id", () => {
    expect(kernelCapabilityDetail(view(), "kernel:other")).toEqual({
      id: "kernel:other",
      name: "kernel:other",
      tools: [],
    });
  });
});

describe("selectionOf", () => {
  it("starts from what is granted", () => {
    expect(selectionOf(sandbox)).toEqual({
      paths: [],
      capabilities: ["kernel:sandbox"],
      capabilitiesTouched: false,
    });
  });
});

describe("kernelCapabilityKey", () => {
  it("knows the sandbox and nothing else", () => {
    expect(kernelCapabilityKey("kernel:sandbox")).toBe("sandbox");
    expect(kernelCapabilityKey("kernel:publish")).toBeNull();
    expect(kernelCapabilityKey("toString")).toBeNull();
  });
});

describe("grantsBody", () => {
  it("leaves kernel capabilities alone when none are declared or held", () => {
    expect(
      grantsBody(view(), {
        paths: [],
        capabilities: [],
        capabilitiesTouched: false,
      }),
    ).toEqual({});
  });

  it("leaves them alone when no switch changed, so a stale pane re-grants nothing", () => {
    expect(
      grantsBody(sandbox, {
        paths: [],
        capabilities: ["kernel:sandbox"],
        capabilitiesTouched: false,
      }),
    ).toEqual({});
  });

  it("sends the complete set once a switch changed, so an unticked one is revoked", () => {
    expect(
      grantsBody(sandbox, {
        paths: [],
        capabilities: [],
        capabilitiesTouched: true,
      }),
    ).toEqual({ kernel_capabilities: [] });
  });

  it("drops an orphan the plugin no longer declares", () => {
    const orphaned = view({
      granted: {
        sql: false,
        sql_ledger: null,
        public_paths: [],
        kernel_capabilities: [],
      },
      orphaned_kernel_capabilities: ["kernel:sandbox"],
    });
    expect(
      grantsBody(orphaned, {
        paths: [],
        capabilities: ["kernel:sandbox"],
        capabilitiesTouched: false,
      }),
    ).toEqual({ kernel_capabilities: [] });
  });
});

describe("installGrantsBody", () => {
  it("answers every declared capability, unticked ones as an empty set", () => {
    expect(
      installGrantsBody(view(), {
        sql: false,
        paths: [],
        capabilities: ["kernel:sandbox"],
      }),
    ).toEqual({});
    expect(
      installGrantsBody(sandbox, { sql: false, paths: [], capabilities: [] }),
    ).toEqual({ kernel_capabilities: [] });
    expect(
      installGrantsBody(sandbox, {
        sql: false,
        paths: [],
        capabilities: ["kernel:sandbox"],
      }),
    ).toEqual({ kernel_capabilities: ["kernel:sandbox"] });
  });
});

describe("isEmptyGrantsBody", () => {
  it("is true only for a body that sets nothing", () => {
    expect(isEmptyGrantsBody({})).toBe(true);
    expect(isEmptyGrantsBody({ kernel_capabilities: [] })).toBe(false);
  });

  it("marks an untouched capability-only pane as nothing to apply", () => {
    expect(isEmptyGrantsBody(grantsBody(sandbox, selectionOf(sandbox)))).toBe(
      true,
    );
  });
});

describe("toggled", () => {
  it("adds and removes without duplicates", () => {
    expect(toggled(["a"], "a", true)).toEqual(["a"]);
    expect(toggled(["a"], "b", true)).toEqual(["a", "b"]);
    expect(toggled(["a", "b"], "a", false)).toEqual(["b"]);
  });
});
