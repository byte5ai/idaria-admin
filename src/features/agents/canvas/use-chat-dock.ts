"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useChatSessionsIfLive } from "@/features/workbench/chat-runtime";
import { hasNoTurns } from "@/lib/core/chat-proactive-merge";
import { isStreamActive, useStreamStore } from "@/lib/core/stream-store";

import {
  type DockChat,
  type RunningChat,
  runningChats,
} from "./canvas-chat-activity";

type SessionOf = ReadonlyMap<string, string>;

const NO_SESSIONS: SessionOf = new Map();

/**
 * The chats behind the docked windows: one per orchestrator, each a chat of
 * its own beside the active one, so the bubble and the chat page keep theirs.
 * Lives in the dock, not in the canvas: it changes with every token.
 */
export function useDockSessions(
  /** Orchestrators with a window, in the order they were opened. */
  slugs: readonly string[],
  /** Told when who is answering, or what it called, changes. */
  onRunning: (running: readonly RunningChat[]) => void,
  /** Told when a window is gone: closed, or its chat deleted elsewhere. */
  onClose: (agentSlug: string) => void,
): {
  chats: readonly DockChat[];
  running: readonly RunningChat[];
  /** A fresh chat with the same orchestrator, in the same window. */
  restart: (agentSlug: string) => void;
  /** Closes the window; a chat nobody wrote in is deleted. */
  close: (agentSlug: string) => void;
} {
  const live = useChatSessionsIfLive();
  const store = useStreamStore();
  const [sessionOf, setSessionOf] = useState<SessionOf>(NO_SESSIONS);
  // Orchestrators whose chat was already asked for: an effect may run twice.
  const asked = useRef(new Set<string>());
  // Chats the session list has shown: only those can have been deleted.
  const seen = useRef(new Set<string>());
  // Callbacks and the unmount read the latest state.
  const latest = useRef({ live, store, sessionOf });
  useEffect(() => {
    latest.current = { live, store, sessionOf };
  }, [live, store, sessionOf]);

  /** Forgets a chat; one nobody wrote in leaves nothing behind. */
  const release = useCallback((sessionId: string) => {
    const now = latest.current;
    if (!now.live || sessionId === now.live.activeId) return;
    const session = now.live.sessions.find((entry) => entry.id === sessionId);
    if (!session || !hasNoTurns(session.messages)) return;
    now.store.dismiss(sessionId);
    void now.live.deleteSession(sessionId, { silent: true });
  }, []);

  // A window without a chat gets one once the sessions are there.
  useEffect(() => {
    if (!live || live.hydrating) return;
    const waiting = slugs.filter(
      (slug) => !sessionOf.has(slug) && !asked.current.has(slug),
    );
    if (waiting.length === 0) return;
    // A new chat becomes the active one; these stand beside it instead.
    const active = live.activeId;
    const opened = waiting.map((slug) => {
      asked.current.add(slug);
      return [slug, live.createSession().id] as const;
    });
    live.setActive(active);
    setSessionOf((current) => new Map([...current, ...opened]));
  }, [slugs, sessionOf, live]);

  /** Takes the orchestrator's chat out of the dock. */
  const forget = useCallback((agentSlug: string) => {
    asked.current.delete(agentSlug);
    setSessionOf(
      (current) => new Map([...current].filter(([slug]) => slug !== agentSlug)),
    );
  }, []);

  const close = useCallback(
    (agentSlug: string) => {
      const sessionId = latest.current.sessionOf.get(agentSlug);
      if (sessionId !== undefined) release(sessionId);
      forget(agentSlug);
      onClose(agentSlug);
    },
    [release, forget, onClose],
  );

  // A chat deleted elsewhere takes its window with it.
  const sessions = live?.sessions;
  useEffect(() => {
    if (!sessions) return;
    const present = new Set(sessions.map((session) => session.id));
    for (const [slug, sessionId] of sessionOf) {
      if (present.has(sessionId)) {
        seen.current.add(sessionId);
      } else if (seen.current.has(sessionId)) {
        forget(slug);
        onClose(slug);
      }
    }
  }, [sessions, sessionOf, forget, onClose]);

  // Leaving the page closes every window.
  useEffect(
    () => () => {
      for (const sessionId of latest.current.sessionOf.values()) {
        release(sessionId);
      }
    },
    [release],
  );

  const restart = useCallback(
    (agentSlug: string) => {
      const sessionId = latest.current.sessionOf.get(agentSlug);
      if (sessionId === undefined) return;
      release(sessionId);
      forget(agentSlug);
    },
    [release, forget],
  );

  const chats = useMemo(
    () =>
      slugs.map((agentSlug) => ({
        agentSlug,
        sessionId: sessionOf.get(agentSlug) ?? null,
      })),
    [slugs, sessionOf],
  );

  // Every token changes the sessions; who runs and what it called rarely does.
  const signature = JSON.stringify(
    runningChats(chats, sessions ?? [], (sessionId) =>
      isStreamActive(store.get(sessionId)),
    ),
  );
  const running = useMemo(
    () => JSON.parse(signature) as RunningChat[],
    [signature],
  );
  useEffect(() => onRunning(running), [running, onRunning]);

  return { chats, running, restart, close };
}
