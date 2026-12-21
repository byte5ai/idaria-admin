import { describe, expect, it } from "vitest";

import { installProgress } from "./install-progress";

describe("plugin installation progress", () => {
  it("keeps all later steps pending until the source request succeeds", () => {
    for (const kind of ["creating", "error"] as const) {
      expect(
        installProgress("unverified", { kind }).map((s) => s.state),
      ).toEqual([
        kind === "error" ? "failed" : "current",
        "pending",
        "pending",
        "pending",
        "pending",
      ]);
    }
  });

  it("keeps a verified package complete during job creation and later failures", () => {
    for (const kind of ["creating", "confirm", "form", "error"] as const) {
      expect(installProgress("verified", { kind }).slice(0, 2)).toEqual([
        { name: "fetch", state: "done" },
        { name: "configure", state: kind === "error" ? "failed" : "current" },
      ]);
    }
    expect(
      installProgress("verified", { kind: "error", activation: {} })[3],
    ).toEqual({ name: "activate", state: "failed" });
  });

  it("starts local packages at configuration", () => {
    expect(installProgress("local", { kind: "creating" })[0]).toEqual({
      name: "configure",
      state: "current",
    });
  });
});
