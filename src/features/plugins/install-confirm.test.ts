import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/core/api";

import {
  installRefusal,
  updateRefusalKernelCapabilities,
  updateRefusalReasons,
} from "./install-confirm";

function refusal(status: number, body: unknown): ApiError {
  return new ApiError(status, "refused", JSON.stringify(body));
}

describe("installRefusal", () => {
  it("reads the archetype descriptor out of the refusal", () => {
    const result = installRefusal(
      refusal(409, {
        code: "install.archetype_confirmation_required",
        details: {
          archetype: { id: "facilitator", omits: ["memory"], adds: [] },
        },
      }),
    );
    expect(result).toEqual({
      kind: "archetype",
      archetype: {
        id: "facilitator",
        omits: ["memory"],
        adds: [],
        requires: [],
      },
    });
  });

  it("knows the system-module refusal", () => {
    expect(
      installRefusal(
        refusal(409, { code: "install.system_module_confirmation_required" }),
      ),
    ).toEqual({ kind: "system_module" });
  });

  it("does not offer a confirmation it cannot describe", () => {
    expect(
      installRefusal(
        refusal(409, { code: "install.archetype_confirmation_required" }),
      ),
    ).toBeNull();
  });

  it("ignores other errors and other statuses", () => {
    expect(
      installRefusal(refusal(409, { code: "install.missing_capability" })),
    ).toBeNull();
    expect(
      installRefusal(
        refusal(500, { code: "install.system_module_confirmation_required" }),
      ),
    ).toBeNull();
    expect(installRefusal(new Error("x"))).toBeNull();
  });
});

describe("updateRefusalReasons", () => {
  it("keeps the known reasons and drops unknown ones", () => {
    expect(
      updateRefusalReasons(
        refusal(409, {
          code: "package.archetype_confirmation_required",
          details: { reasons: ["moves_database", "something_new"] },
        }),
      ),
    ).toEqual(["moves_database"]);
  });

  it("still asks without reasons", () => {
    expect(
      updateRefusalReasons(
        refusal(409, { code: "package.archetype_confirmation_required" }),
      ),
    ).toEqual([]);
  });

  it("is null for other refusals", () => {
    expect(
      updateRefusalReasons(refusal(409, { code: "package.downgrade_blocked" })),
    ).toBeNull();
  });

  it("knows the kernel-capability reason (ADR-0407)", () => {
    expect(
      updateRefusalReasons(
        refusal(409, {
          code: "package.archetype_confirmation_required",
          details: { reasons: ["adds_kernel_capabilities"] },
        }),
      ),
    ).toEqual(["adds_kernel_capabilities"]);
  });
});

describe("updateRefusalKernelCapabilities", () => {
  it("lists the newly requested capabilities", () => {
    expect(
      updateRefusalKernelCapabilities(
        refusal(409, {
          code: "package.archetype_confirmation_required",
          details: {
            reasons: ["adds_kernel_capabilities"],
            kernel_capabilities: ["kernel:sandbox", 7, ""],
          },
        }),
      ),
    ).toEqual(["kernel:sandbox"]);
  });

  it("is empty without the list or for other errors", () => {
    expect(
      updateRefusalKernelCapabilities(
        refusal(409, {
          code: "package.archetype_confirmation_required",
          details: null,
        }),
      ),
    ).toEqual([]);
    expect(
      updateRefusalKernelCapabilities(
        refusal(409, {
          code: "package.downgrade_blocked",
          details: { kernel_capabilities: ["kernel:sandbox"] },
        }),
      ),
    ).toEqual([]);
  });
});
