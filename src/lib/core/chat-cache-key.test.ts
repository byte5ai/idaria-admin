import { describe, expect, it, vi } from "vitest";

import {
  adoptLegacyChats,
  chatCacheKeys,
  identityFromList,
  localOnlyAction,
  mayReloadForIdentity,
  releaseChatCachesOnSignOut,
  removeOtherAccountsChatCaches,
  removeOtherChatCaches,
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
  it("keeps only the cache of the confirmed installation and account", () => {
    window.localStorage.clear();
    window.localStorage.setItem("idaria-chat-sessions:i1:a1", "[]");
    window.localStorage.setItem("idaria-chat-sessions:i1:a2", "[]");
    window.localStorage.setItem("idaria-chat-active-id:i1:a1", "x");
    window.localStorage.setItem("idaria-chat-active-id:i1:a2", "z");
    window.localStorage.setItem("idaria-chat-sessions:i0:a1", "[]");
    window.localStorage.setItem("idaria-chat-active-id:i0:a1", "y");
    window.localStorage.setItem("idaria-chat-sessions:i1:a1:x", "[]");
    window.localStorage.setItem("unrelated", "keep");
    removeOtherChatCaches(window.localStorage, {
      instanceId: "i1",
      accountId: "a1",
    });
    const keys = Object.keys(window.localStorage).sort();
    expect(keys).toEqual([
      "idaria-chat-active-id:i1:a1",
      "idaria-chat-sessions:i1:a1",
      "unrelated",
    ]);
  });

  it("keeps the chats of the signed-in account only (#53)", () => {
    window.localStorage.clear();
    window.localStorage.setItem("idaria-chat-sessions:i1:a1", "[]");
    window.localStorage.setItem("idaria-chat-active-id:i1:a1", "x");
    window.localStorage.setItem("idaria-chat-sessions:i1:a2", "[]");
    window.localStorage.setItem("idaria-chat-active-id:i1:a2", "y");
    window.localStorage.setItem("idaria-chat-sessions:i1:xa1", "[]");
    window.localStorage.setItem("unrelated", "keep");
    removeOtherAccountsChatCaches(window.localStorage, "a1");
    expect(Object.keys(window.localStorage).sort()).toEqual([
      "idaria-chat-active-id:i1:a1",
      "idaria-chat-sessions:i1:a1",
      "unrelated",
    ]);
    // Without a usable account nothing is removed.
    removeOtherAccountsChatCaches(window.localStorage, "");
    expect(Object.keys(window.localStorage)).toHaveLength(3);
  });

  it("leaves no chat cache behind on sign-out (#53)", () => {
    window.localStorage.clear();
    window.localStorage.setItem("idaria-chat-sessions:i1:a1", "[]");
    window.localStorage.setItem("idaria-chat-sessions:i1:a2", "[]");
    window.localStorage.setItem("idaria-chat-active-id:i1:a1", "x");
    window.localStorage.setItem("idaria-chat-sessions:i0:a1", "[]");
    window.localStorage.setItem("odoo-bot-chat-sessions", "[]");
    window.localStorage.setItem("odoo-bot-chat-active-id", "x");
    window.localStorage.setItem("odoo-bot-scope", "s");
    window.localStorage.setItem("idaria.flows.chat-draft", "{}");
    window.localStorage.setItem("unrelated", "keep");
    const released = vi.fn();
    window.addEventListener("idaria:chat-cache-release", released);
    releaseChatCachesOnSignOut();
    window.removeEventListener("idaria:chat-cache-release", released);
    expect(released).toHaveBeenCalledTimes(1);
    expect(Object.keys(window.localStorage)).toEqual(["unrelated"]);
  });

  it("allows a reload for a changed identity at most once a minute", () => {
    window.sessionStorage.clear();
    expect(mayReloadForIdentity(window.sessionStorage, 1_000_000)).toBe(true);
    expect(mayReloadForIdentity(window.sessionStorage, 1_030_000)).toBe(false);
    expect(mayReloadForIdentity(window.sessionStorage, 1_061_000)).toBe(true);
  });
});
