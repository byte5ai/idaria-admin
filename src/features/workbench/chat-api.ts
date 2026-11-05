import { ApiError } from "@/lib/core/api";

/** Clears the pinned snapshot; the next turn captures the current default. */
export async function rebindSession(sessionId: string): Promise<void> {
  const path = `/bot-api/chat/sessions/${encodeURIComponent(sessionId)}/re-snapshot`;
  const res = await fetch(path, { method: "POST", credentials: "include" });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new ApiError(res.status, `re-snapshot failed: ${res.status}`, body);
  }
}
