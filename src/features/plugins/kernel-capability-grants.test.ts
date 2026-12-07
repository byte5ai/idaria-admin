import { describe, expect, it } from "vitest";

import type { PluginGrantsView } from "@/lib/core/api";

import {
  kernelCapabilityDetail,
  kernelCapabilityGrants,
  kernelCapabilityKey,
} from "./kernel-capability-grants";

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

describe("kernelCapabilityKey", () => {
  it("knows the sandbox and nothing else", () => {
    expect(kernelCapabilityKey("kernel:sandbox")).toBe("sandbox");
    expect(kernelCapabilityKey("kernel:publish")).toBeNull();
    expect(kernelCapabilityKey("toString")).toBeNull();
  });
});
