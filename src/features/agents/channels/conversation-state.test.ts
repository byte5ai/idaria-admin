import { describe, expect, it } from "vitest";

import { isQuietConversation, isStaleBinding } from "./conversation-state";

const unlisted = { stale: true, channel_type: "teams" };
const listed = { stale: false, channel_type: "teams" };

describe("conversation state", () => {
  it("is quiet when the channel runs and does not list the key", () => {
    const list = { directory_types: ["teams"] };
    expect(isQuietConversation(unlisted, list)).toBe(true);
    expect(isStaleBinding(unlisted, list)).toBe(false);
  });

  it("is stale when nothing serves the channel type", () => {
    const list = { directory_types: ["telegram"] };
    expect(isQuietConversation(unlisted, list)).toBe(false);
    expect(isStaleBinding(unlisted, list)).toBe(true);
    expect(isStaleBinding(unlisted, undefined)).toBe(true);
  });

  it("is neither for a listed conversation", () => {
    const list = { directory_types: ["teams"] };
    expect(isQuietConversation(listed, list)).toBe(false);
    expect(isStaleBinding(listed, list)).toBe(false);
  });
});
