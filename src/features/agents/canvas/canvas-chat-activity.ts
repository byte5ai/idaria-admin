import type { ChatSession } from "@/lib/core/chat-sessions";

import type { CanvasActivity } from "./canvas-activity";

/** The channel the debug chat reaches an orchestrator through. */
export const CHAT_CHANNEL = "web";

/** A test chat docked under the canvas. `null` = its chat is not opened yet. */
export type DockChat = { agentSlug: string; sessionId: string | null };

/** A docked chat whose orchestrator is answering right now. */
export type RunningChat = {
  sessionId: string;
  agentSlug: string;
  /** Plugins whose tools the answer has called so far. */
  pluginIds: string[];
};

/**
 * The plugins behind the tools of the answer that is being written. The
 * stream names the owner of each tool call; helper tools have none.
 */
export function pluginsCalled(session: ChatSession | undefined): string[] {
  const last = session?.messages.at(-1);
  if (!last || last.role !== "assistant" || last.streaming !== true) return [];
  return [
    ...new Set(
      (last.tools ?? []).flatMap((tool) => (tool.agent ? [tool.agent.id] : [])),
    ),
  ];
}

/** The docked chats with a turn in flight, as this browser knows them. */
export function runningChats(
  chats: readonly DockChat[],
  sessions: readonly ChatSession[],
  isRunning: (sessionId: string) => boolean,
): RunningChat[] {
  return chats.flatMap((chat) =>
    chat.sessionId !== null && isRunning(chat.sessionId)
      ? [
          {
            sessionId: chat.sessionId,
            agentSlug: chat.agentSlug,
            pluginIds: pluginsCalled(
              sessions.find((session) => session.id === chat.sessionId),
            ),
          },
        ]
      : [],
  );
}

/**
 * A running test chat as an activity: it arrives through the web channel and
 * travels on to the systems its answer has called.
 * Left out once the instance lists a turn of that orchestrator on the web
 * channel itself, so the same answer is not counted twice.
 */
export function chatActivities(
  running: readonly RunningChat[],
  reported: readonly CanvasActivity[],
): CanvasActivity[] {
  return running
    .filter(
      (chat) =>
        !reported.some(
          (activity) =>
            activity.kind === "turn" &&
            activity.agentSlug === chat.agentSlug &&
            activity.channelType === CHAT_CHANNEL,
        ),
    )
    .map((chat) => ({
      id: `chat:${chat.sessionId}`,
      kind: "chat" as const,
      agentSlug: chat.agentSlug,
      channelType: CHAT_CHANNEL,
      channelKey: null,
      pluginIds: chat.pluginIds,
    }));
}
