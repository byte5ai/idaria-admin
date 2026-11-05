"use client";

import { createContext, type ReactNode, useContext } from "react";

import { ChatSessionsProvider } from "@/lib/core/chat-sessions-context";
import { StreamStoreProvider } from "@/lib/core/stream-store";

import { StreamRunner } from "./stream-runner";

const Mounted = createContext(false);

/**
 * Session state and the stream loop. A turn lives as long as this does, so it
 * belongs as high in the tree as navigation should not end a turn. Nesting is
 * harmless: only the outermost one mounts.
 */
export function ChatRuntime({ children }: { children: ReactNode }) {
  const mounted = useContext(Mounted);
  if (mounted) return children;
  return (
    <Mounted.Provider value={true}>
      <ChatSessionsProvider>
        <StreamStoreProvider>
          <StreamRunner />
          {children}
        </StreamStoreProvider>
      </ChatSessionsProvider>
    </Mounted.Provider>
  );
}
