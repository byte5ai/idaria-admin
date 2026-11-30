import { ApiError } from "@/lib/core/api";
import {
  coerceSession,
  type SessionAgentSnapshot,
} from "@/lib/core/chat-sessions";

/** Clears the pinned snapshot; the next turn captures the current default. */
export async function rebindSession(sessionId: string): Promise<void> {
  const path = `/bot-api/chat/sessions/${encodeURIComponent(sessionId)}/re-snapshot`;
  const res = await fetch(path, { method: "POST", credentials: "include" });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new ApiError(res.status, `re-snapshot failed: ${res.status}`, body);
  }
}

/**
 * The agent the server pinned the chat to. The browser keeps its own copy of
 * a chat and never receives the snapshot the server captures on the first
 * turn, so a reloaded chat asks for it. `null` when the server has none.
 */
export async function fetchSessionSnapshot(
  sessionId: string,
): Promise<SessionAgentSnapshot | null> {
  const path = `/bot-api/chat/sessions/${encodeURIComponent(sessionId)}`;
  const res = await fetch(path, { credentials: "include" });
  if (res.status === 404) return null;
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new ApiError(res.status, `session read failed: ${res.status}`, body);
  }
  return coerceSession(await res.json())?.snapshot ?? null;
}
