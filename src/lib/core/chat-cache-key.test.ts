import { describe, expect, it } from "vitest";

import {
  adoptLegacyChats,
  chatCacheKeys,
  identityFromList,
  localOnlyAction,
  mayReloadForIdentity,
  removeOtherInstallationCaches,
} from "./chat-cache-key";

/** #2461 — the browser chat cache belongs to one installation and one account. */
describe("chat cache key", () => {
  it("keys the cache by installation and account", () => {
    expect(chatCacheKeys({ instanceId: "i1", accountId: "a1" })).toEqual({
      sessions: "idaria-chat-sessions:i1:a1",
      active: "idaria-chat-active-id:i1:a1",
    });
  });

  it("reads the identity only when the list names both", () => {
    expect(
      identityFromList({ sessions: [], instanceId: "i1", accountId: "a1" }),
    ).toEqual({ instanceId: "i1", accountId: "a1" });
    expect(identityFromList({ sessions: [], instanceId: "i1" })).toBeNull();
    expect(identityFromList({ sessions: [] })).toBeNull();
    expect(identityFromList({ instanceId: "", accountId: "a1" })).toBeNull();
    expect(identityFromList(null)).toBeNull();
  });

  it("pushes a local-only chat only when it was never acknowledged", () => {
    expect(localOnlyAction({ id: "c" })).toBe("push");
    expect(localOnlyAction({ id: "c", ackedBy: "i1" })).toBe("drop");
  });

  it("takes over only legacy chats the server already stores", () => {
    const adopted = adoptLegacyChats(
      [{ id: "known" }, { id: "foreign" }],
      new Set(["known"]),
      "i1",
    );
    expect(adopted).toEqual([{ id: "known", ackedBy: "i1" }]);
  });
});

describe("chat cache housekeeping", () => {
  it("removes the caches of other installations only", () => {
    window.localStorage.clear();
    window.localStorage.setItem("idaria-chat-sessions:i1:a1", "[]");
    window.localStorage.setItem("idaria-chat-sessions:i1:a2", "[]");
    window.localStorage.setItem("idaria-chat-active-id:i1:a1", "x");
    window.localStorage.setItem("idaria-chat-sessions:i0:a1", "[]");
    window.localStorage.setItem("idaria-chat-active-id:i0:a1", "y");
    window.localStorage.setItem("unrelated", "keep");
    removeOtherInstallationCaches(window.localStorage, {
      instanceId: "i1",
      accountId: "a1",
    });
    const keys = Object.keys(window.localStorage).sort();
    expect(keys).toEqual([
      "idaria-chat-active-id:i1:a1",
      "idaria-chat-sessions:i1:a1",
      "idaria-chat-sessions:i1:a2",
      "unrelated",
    ]);
  });

  it("allows a reload for a changed identity at most once a minute", () => {
    window.sessionStorage.clear();
    expect(mayReloadForIdentity(window.sessionStorage, 1_000_000)).toBe(true);
    expect(mayReloadForIdentity(window.sessionStorage, 1_030_000)).toBe(false);
    expect(mayReloadForIdentity(window.sessionStorage, 1_061_000)).toBe(true);
  });
});
