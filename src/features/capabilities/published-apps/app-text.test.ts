import { describe, expect, it } from "vitest";

import type { PublishedAppDto } from "@/lib/core/admin-publish";

import { liveState, shortHash } from "./app-text";

const app = {
  app_id: "a",
  name: "A",
  current_version: 3,
  latest_version: 3,
  version_count: 3,
  updated_at: "2026-11-30T10:00:00Z",
} satisfies PublishedAppDto;

describe("liveState", () => {
  it("tells no live version, the newest and an older one apart", () => {
    expect(liveState({ ...app, current_version: null })).toEqual({
      kind: "not_live",
    });
    expect(liveState(app)).toEqual({ kind: "latest", version: 3 });
    expect(liveState({ ...app, current_version: 2 })).toEqual({
      kind: "older",
      version: 2,
      latest: 3,
    });
  });
});

describe("shortHash", () => {
  it("keeps twelve characters", () => {
    expect(shortHash("0123456789abcdef0123")).toBe("0123456789ab");
  });
});
