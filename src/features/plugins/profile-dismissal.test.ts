import { beforeEach, describe, expect, it } from "vitest";

import type { ProfileApplyOutcome } from "@/lib/core/profile-types";

import {
  readProfilesDismissed,
  storeProfileApplied,
  storeProfilesDismissed,
} from "./profile-dismissal";

const BLANK: ProfileApplyOutcome = {
  profile_id: "blank",
  installed: [],
  skipped: [],
  errored: [],
};

// A new tab shares localStorage with the old one and starts with an empty
// sessionStorage.
function openNewTab(): void {
  window.sessionStorage.clear();
}

beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
});

describe("start profile dialog", () => {
  it("is open on a first visit", () => {
    expect(readProfilesDismissed()).toBe(false);
  });

  it("stays closed in a new tab after a profile without plugins was applied", () => {
    storeProfileApplied(BLANK);
    storeProfilesDismissed();
    openNewTab();
    expect(readProfilesDismissed()).toBe(true);
  });

  it("stays closed after an apply even when Done was never clicked", () => {
    storeProfileApplied(BLANK);
    expect(readProfilesDismissed()).toBe(true);
  });

  it("returns in a new tab after Later", () => {
    storeProfilesDismissed();
    expect(readProfilesDismissed()).toBe(true);
    openNewTab();
    expect(readProfilesDismissed()).toBe(false);
  });

  it("returns in a new tab after an apply with failures", () => {
    storeProfileApplied({
      ...BLANK,
      profile_id: "minimal-dev",
      errored: [
        { id: "@idaria/embeddings", reason: "register_failed", message: "x" },
      ],
    });
    storeProfilesDismissed();
    openNewTab();
    expect(readProfilesDismissed()).toBe(false);
  });
});
