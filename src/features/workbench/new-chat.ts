"use client";

import { useCallback, useSyncExternalStore } from "react";

import type { Message } from "@/lib/core/chat-sessions";
import { dismissSeenTurns, useStreamStore } from "@/lib/core/stream-store";

import { useLiveChatSessions } from "./chat-runtime";

/**
 * How often "New chat" was asked for. A store and not state: the button and
 * the thread that reloads its agents on it are siblings (page, popover).
 */
type Listener = () => void;
const listeners = new Set<Listener>();
let requests = 0;

function subscribe(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Changes with every "New chat", also when no chat was added. */
export function useNewChatRequests(): number {
  return useSyncExternalStore(
    subscribe,
    () => requests,
    () => 0,
  );
}

/** A chat without any message is the new chat already. */
export function isUnusedChat(messages: readonly Message[]): boolean {
  return messages.length === 0;
}

/**
 * "New chat" of the page and the popover. An unused active chat stays the
 * active one, so repeated clicks leave one empty chat instead of many.
 */
export function useNewChat(): () => void {
  const store = useStreamStore();
  const { activeId, activeSession, createSession } = useLiveChatSessions();
  return useCallback(() => {
    dismissSeenTurns(store, activeId);
    if (!isUnusedChat(activeSession.messages)) createSession();
    requests += 1;
    listeners.forEach((listener) => listener());
  }, [store, activeId, activeSession, createSession]);
}
