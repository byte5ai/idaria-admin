import { describe, expect, it } from "vitest";

import { versionLabel } from "./workflow-version";

const BASE = {
  id: "w",
  slug: "w",
  name: "W",
  description: null,
  status: "enabled" as const,
};
const label = (version: number) => `v${String(version)}`;

describe("versionLabel", () => {
  it("names the version number", () => {
    expect(
      versionLabel(
        { ...BASE, activeVersionId: "73c9c074-8f32", activeVersionNumber: 2 },
        label,
      ),
    ).toBe("v2");
  });
  it("falls back to the short id, and a dash without a version", () => {
    expect(
      versionLabel({ ...BASE, activeVersionId: "73c9c074-8f32" }, label),
    ).toBe("73c9c074");
    expect(versionLabel({ ...BASE, activeVersionId: null }, label)).toBe("–");
  });
});
