import { describe, expect, it } from "vitest";

import { manualUpdateTarget } from "./update-manual";

const LATEST = {
  tag: "v0.244.0",
  url: "https://example.test/r",
  publishedAt: "2026-11-01T00:00:00Z",
  prerelease: false,
};

describe("manualUpdateTarget", () => {
  it("names the newer release", () => {
    expect(manualUpdateTarget({ latest: LATEST, updateAvailable: true })).toBe(
      "v0.244.0",
    );
  });
  it("names nothing when the latest release is not newer", () => {
    expect(
      manualUpdateTarget({ latest: LATEST, updateAvailable: false }),
    ).toBeNull();
  });
  it("names nothing when the lookup failed", () => {
    expect(
      manualUpdateTarget({ latest: null, updateAvailable: false }),
    ).toBeNull();
  });
});
