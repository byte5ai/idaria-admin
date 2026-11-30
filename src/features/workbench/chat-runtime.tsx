"use client";

import { usePathname } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

import type { UseChatSessionsResult } from "@/lib/core/chat-sessions";
import {
  ChatSessionsProvider,
  useChatSessionsCtx,
} from "@/lib/core/chat-sessions-context";
import { StreamStoreProvider } from "@/lib/core/stream-store";

import { StreamRunner } from "./stream-runner";

export const CHAT_PATH = "/workbench/chat";

/**
 * The live session state, published by the sessions host. A store and not a
 * context: the host mounts beside the page, not around it, so starting it
 * does not remount the page (and lose its input).
 */
type Listener = () => void;
const listeners = new Set<Listener>();
let current: UseChatSessionsResult | null = null;

function publish(value: UseChatSessionsResult | null) {
  current = value;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The chat sessions, or `null` while the chat has not been opened. */
export function useChatSessionsIfLive(): UseChatSessionsResult | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
}

/** Inside `RequireChatSessions` only. */
export function useLiveChatSessions(): UseChatSessionsResult {
  const value = useChatSessionsIfLive();
  if (!value) throw new Error("chat sessions used before the chat started");
  return value;
}

/** Renders its children once the sessions host runs; `fallback` before. */
export function RequireChatSessions({
  children,
  fallback = null,
}: {
  children: ReactNode;
  fallback?: ReactNode;
}) {
  return useChatSessionsIfLive() ? children : fallback;
}

function Publisher(): null {
  const value = useChatSessionsCtx();
  useLayoutEffect(() => publish(value), [value]);
  useLayoutEffect(() => () => publish(null), []);
  return null;
}

type Activation = { live: boolean; activate: () => void };
const ActivationContext = createContext<Activation>({
  live: false,
  activate: () => undefined,
});

/** Whether the chat runs, and how to start it (the bubble opening). */
export function useChatActivation(): Activation {
  return useContext(ActivationContext);
}

const Mounted = createContext(false);

/**
 * Session state and the stream loop. Nothing of the chat touches the server
 * until the chat is opened (the bubble, or `/workbench/chat`): before that a
 * page load sends no session reads or writes and no delivery stream. Once
 * started it stays for the life of the page, so navigation does not end a
 * turn. Nesting is harmless: only the outermost one mounts.
 */
export function ChatRuntime({ children }: { children: ReactNode }) {
  const mounted = useContext(Mounted);
  const pathname = usePathname();
  const [started, setStarted] = useState(false);
  const onChatPage = pathname.startsWith(CHAT_PATH);
  // Sticky: leaving the chat page must not stop a running turn.
  if (onChatPage && !started) setStarted(true);
  const live = started || onChatPage;
  const activate = useCallback(() => setStarted(true), []);
  const activation = useMemo(() => ({ live, activate }), [live, activate]);

  if (mounted) return children;
  return (
    <Mounted.Provider value={true}>
      <ActivationContext.Provider value={activation}>
        <StreamStoreProvider>
          {live && (
            <ChatSessionsProvider>
              <Publisher />
              <StreamRunner />
            </ChatSessionsProvider>
          )}
          {children}
        </StreamStoreProvider>
      </ActivationContext.Provider>
    </Mounted.Provider>
  );
}
