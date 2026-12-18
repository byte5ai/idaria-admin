/**
 * #131 — "New chat" keeps one unused chat instead of adding another, and
 * tells the thread every time so it reads the agent directory again.
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Message } from "@/lib/core/chat-sessions";

import { isUnusedChat, useNewChat, useNewChatRequests } from "./new-chat";

const USER: Message = { id: "u1", role: "user", content: "Hi", startedAt: 1 };
const DELIVERY: Message = {
  id: "proactive-1",
  role: "assistant",
  content: "Report",
  startedAt: 1,
  proactive: { deliveredAt: 1 },
};

const live = vi.hoisted(() => ({
  messages: [] as unknown[],
  createSession: vi.fn(),
}));

vi.mock("./chat-runtime", () => ({
  useLiveChatSessions: () => ({
    activeId: "active",
    activeSession: { id: "active", messages: live.messages },
    createSession: live.createSession,
  }),
}));

vi.mock("@/lib/core/stream-store", () => ({
  useStreamStore: () => ({ get: () => undefined, dismiss: () => undefined }),
  dismissSeenTurns: () => undefined,
}));

describe("isUnusedChat", () => {
  it("holds for a chat without messages", () => {
    expect(isUnusedChat([])).toBe(true);
  });

  it("fails once someone wrote", () => {
    expect(isUnusedChat([USER])).toBe(false);
  });

  it("fails for a chat that only holds routine deliveries", () => {
    expect(isUnusedChat([DELIVERY])).toBe(false);
  });
});

describe("useNewChat", () => {
  let root: Root;
  let start: () => void = () => undefined;
  let requests = 0;

  function Probe(): null {
    start = useNewChat();
    requests = useNewChatRequests();
    return null;
  }

  beforeEach(() => {
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    live.createSession.mockClear();
    root = createRoot(document.createElement("div"));
  });

  afterEach(() => {
    act(() => root.unmount());
  });

  it("adds no chat while the active one is unused, however often", () => {
    live.messages = [];
    act(() => root.render(createElement(Probe)));
    const before = requests;
    act(() => start());
    act(() => start());
    act(() => start());
    expect(live.createSession).not.toHaveBeenCalled();
    // Still a request each time: the thread reloads its agents on it.
    expect(requests).toBe(before + 3);
  });

  it("adds a chat once the active one was used", () => {
    live.messages = [USER];
    act(() => root.render(createElement(Probe)));
    const before = requests;
    act(() => start());
    expect(live.createSession).toHaveBeenCalledTimes(1);
    expect(requests).toBe(before + 1);
  });
});
