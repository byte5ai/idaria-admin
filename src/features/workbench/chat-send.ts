import { ApiError } from "@/lib/core/api";
import { hasNoTurns, isRoutineDelivery } from "@/lib/core/chat-proactive-merge";
import {
  type ChatSession,
  deriveTitle,
  type Message,
  type MessageUpload,
} from "@/lib/core/chat-sessions";
import type { ChatUploadError, UploadedFile } from "@/lib/core/chat-uploads";
import type { StreamRecord } from "@/lib/core/stream-store";

import { DEFAULT_TITLE } from "./chat-model";

/** What a sent user message keeps of its files: display data, no storage key. */
export function messageUploadsOf(
  files: readonly UploadedFile[],
): MessageUpload[] {
  return files.map((file) => ({
    fileName: file.fileName,
    contentType: file.contentType,
    sizeBytes: file.sizeBytes,
  }));
}

/** The turn's references to its files, as `POST /chat/stream` takes them. */
export function attachmentRefsOf(
  files: readonly UploadedFile[],
): { storageKey: string }[] {
  return files.map((file) => ({ storageKey: file.storageKey }));
}

/** The text a first message names its chat by; a files-only message by its files. */
export function titleSource(
  text: string,
  files: readonly UploadedFile[],
): string {
  return text || files.map((file) => file.fileName).join(", ");
}

/**
 * The name a first message gives its chat, or `undefined` when the chat keeps
 * its title. Only a chat nobody named yet (default title, no turn) is named
 * after its first message; a name given before the first message, or kept
 * through a reset, stays.
 */
export function firstMessageTitle(
  title: string,
  noTurns: boolean,
  text: string,
  files: readonly UploadedFile[],
): string | undefined {
  if (title !== DEFAULT_TITLE || !noTurns) return undefined;
  const named = deriveTitle(titleSource(text, files));
  return named === title ? undefined : named;
}

/** The chat's title once a message is sent. */
export function titleAfterSend(
  session: Pick<ChatSession, "title" | "messages">,
  text: string,
  files: readonly UploadedFile[],
): string {
  return (
    firstMessageTitle(
      session.title,
      hasNoTurns(session.messages),
      text,
      files,
    ) ?? session.title
  );
}

type UnavailableReason = NonNullable<StreamRecord["agentUnavailableReason"]>;

/** How a refused `POST /chat/stream` reads, and what it flags for recovery. */
export type StreamRefusal =
  | {
      kind: "unavailable";
      reason: Exclude<UnavailableReason, "no_agents_active">;
      slug: string;
    }
  | { kind: "no_agents" }
  | { kind: "unknown_attachment" }
  | { kind: "message"; text: string | undefined };

/** Maps the JSON body of a refused stream request (old `StreamRunner`). */
export function classifyStreamRefusal(
  status: number,
  body: {
    error?: string;
    message?: string;
    slug?: string;
    reason?: string;
    code?: string;
  },
): StreamRefusal {
  if (status === 503 && body.error === "agent_unavailable") {
    return {
      kind: "unavailable",
      // #2314 — the pinned agent was deleted and its slug now names another.
      reason:
        body.reason === "agent_deleted" ? "agent_deleted" : "agent_unavailable",
      slug: body.slug ?? "",
    };
  }
  if (status === 503 && body.error === "no_agents_active") {
    return { kind: "no_agents" };
  }
  if (status === 400 && body.code === "chat_upload.unknown_attachment") {
    return { kind: "unknown_attachment" };
  }
  return { kind: "message", text: body.message ?? body.error };
}

/** Notice codes the directory names for a missing default agent. */
const DEFAULT_NOTICE_CODES = [
  "no_agent",
  "agent_not_available",
  "agent_disabled",
  "agent_deleted",
] as const;

export type DefaultNoticeKey =
  (typeof DEFAULT_NOTICE_CODES)[number] | "generic";

/** The text key for the server's notice code; unknown codes read generic. */
export function defaultNoticeKey(code: string): DefaultNoticeKey {
  return DEFAULT_NOTICE_CODES.find((known) => known === code) ?? "generic";
}

/**
 * The notice the header shows beside `listed` agents, or `null`. `no_agent`
 * only says that no default is set, so it says nothing when there is no
 * agent to choose (#151).
 */
export function headerNoticeKey(
  code: string | null | undefined,
  listed: number,
): DefaultNoticeKey | null {
  if (!code || (code === "no_agent" && listed === 0)) return null;
  return defaultNoticeKey(code);
}

/**
 * The directory's answer while no agent runtime runs: no provider key is
 * stored. Reloading cannot change that, model access can (#152).
 */
export function isNoAgentRuntime(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 503 &&
    error.code === "management_layer_unavailable"
  );
}

/** Two letters for an agent without an avatar. */
export function agentInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters =
    words.length > 1
      ? `${Array.from(words[0] ?? "")[0] ?? ""}${Array.from(words[1] ?? "")[0] ?? ""}`
      : Array.from(words[0] ?? "")
          .slice(0, 2)
          .join("");
  return letters.toUpperCase() || "?";
}

/** The slug the first turn goes to: chosen, default, else the only agent. */
export function firstTurnSlug(
  selected: string | undefined,
  defaultSlug: string | null | undefined,
  agents: readonly { slug: string }[],
): string | undefined {
  return (
    selected ??
    defaultSlug ??
    (agents.length === 1 ? agents[0]?.slug : undefined)
  );
}

/** Notices of a `/agent` command; the server drops the chat's pin with them (#2055). */
const PIN_RELEASE_CODES: ReadonlySet<string> = new Set([
  "agent_selected",
  "agent_selection_cleared",
]);

/**
 * The agent a chat is pinned to, from what the server recorded: the session
 * snapshot, else the speaker the server stamped on the latest agent answer
 * (`agent_bound` stamps it on a live turn too). After a `/agent` notice only
 * the answers after it count: a snapshot this browser kept from before is
 * stale. `undefined` when nothing is known; the first-turn pick is never
 * shown as the pin.
 */
export function pinnedSlugOf(
  session: Pick<ChatSession, "snapshot" | "messages">,
  /** Ignore answers before this time (the pin was dropped then). */
  since = -Infinity,
): string | undefined {
  let latestSpeaker: string | undefined;
  for (let i = session.messages.length - 1; i >= 0; i -= 1) {
    const message = session.messages[i];
    if (!message || message.startedAt < since) break;
    if (PIN_RELEASE_CODES.has(message.systemNotice?.code ?? "")) {
      return latestSpeaker;
    }
    if (latestSpeaker === undefined && message.speaker?.kind === "agent") {
      latestSpeaker = message.speaker.slug;
    }
  }
  return session.snapshot?.agentSlug ?? latestSpeaker;
}

/** Routing notices after which nobody is addressed and nothing is pinned. */
const UNADDRESSED_CODES: ReadonlySet<string> = new Set([
  "no_agent",
  "agent_unknown",
  "agent_not_available",
  "agent_disabled",
  "agent_deleted",
]);

/** The message shows that the server gave the chat to an agent, or may have. */
function reachedAgent(message: Message): boolean {
  if (message.role === "user" || isRoutineDelivery(message)) return false;
  if (message.speaker?.kind === "agent") return true;
  if (message.systemNotice) {
    return !UNADDRESSED_CODES.has(message.systemNotice.code);
  }
  // A failure before `agent_bound` (kernel down, refused request) reached nobody.
  return message.error !== true;
}

/**
 * No turn of this chat has reached an agent yet, so the server holds no pin
 * (it captures one when a turn starts with an agent): the next message still
 * carries the picked agent. A failed first message and a "no agent addressed"
 * notice leave a chat in this state (#132).
 */
export function awaitsFirstAgent(messages: readonly Message[]): boolean {
  return !messages.some(reachedAgent);
}

/** i18n key segment (`upload.error.<key>`) for a refused upload. */
export const UPLOAD_ERROR_KEY: Record<ChatUploadError, string> = {
  tooLarge: "too_large",
  unsupportedType: "unsupported_type",
  tooMany: "too_many",
  empty: "empty",
  storeUnavailable: "store_unavailable",
  chatLimit: "chat_limit",
  accountLimit: "account_limit",
  contentMismatch: "content_mismatch",
  noAccount: "no_account",
  failed: "failed",
};

/**
 * The harness stamps the kernel path (`/api/v1/…/identity/avatar`); the
 * browser reaches it through `/bot-api/`. Anything else is not shown.
 */
export function speakerAvatarUrl(url: string | undefined): string | null {
  if (!url?.startsWith("/api/")) return null;
  return url.replace(/^\/api\//, "/bot-api/");
}
