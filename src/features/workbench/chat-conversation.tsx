"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  Button,
  Cone,
  ConfirmAction,
  Hint,
  Skeleton,
  Stack,
} from "@/components/ui";
import { cn } from "@/lib/cn";
import type { AnswerVerbosity } from "@/lib/core/agent-identity";
import { listEnabledAgents } from "@/lib/core/agents";
import { hasNoTurns } from "@/lib/core/chat-proactive-merge";
import {
  deriveTitle,
  type Message,
  newSessionId,
  stripStaleInteractives,
} from "@/lib/core/chat-sessions";
import { useChatSessionsCtx } from "@/lib/core/chat-sessions-context";
import { isStreamActive, useStreamStore } from "@/lib/core/stream-store";
import { useStickToBottom } from "@/lib/core/use-stick-to-bottom";
import { useResource } from "@/lib/use-resource";

import { AgentRecovery, NoOrchestrator } from "./agent-recovery";
import { AssistantMessage } from "./assistant-message";
import { ChatHeader } from "./chat-header";
import {
  type ChatMessage,
  isMcpInputReply,
  latestMessageWith,
  resizableQuestionFor,
} from "./chat-model";
import { Composer, type ResetResult } from "./composer";
import { useSessionTitle } from "./session-list";

function UserMessage({ message }: { message: Message }) {
  const t = useTranslations("workbench");
  return (
    <div className="max-w-[70%] self-end rounded-12 border border-line bg-lit px-14 py-10 text-15 wrap-anywhere whitespace-pre-wrap text-ink">
      {isMcpInputReply(message.content) ? t("mcp_input.sent") : message.content}
    </div>
  );
}

function EmptyChat({ hydrating }: { hydrating: boolean }) {
  const t = useTranslations("workbench");
  if (hydrating) {
    return (
      <Stack gap={14}>
        <Skeleton height={14} width="40%" />
        <Skeleton height={12} width="72%" />
        <Skeleton height={12} width="60%" />
      </Stack>
    );
  }
  return (
    <div className="relative flex min-h-0 flex-1 items-center justify-center">
      <Cone variant="panel" />
      <div className="relative flex max-w-[64ch] flex-col items-center gap-6 text-center">
        <span className="text-16 leading-[1.65] font-light text-ink">
          {t("empty.title")}
        </span>
        <Hint>{t("empty.hint")}</Hint>
      </div>
    </div>
  );
}

function ResetControl({
  start,
  canReset,
  onEmpty,
}: {
  start: () => void;
  canReset: boolean;
  onEmpty: () => void;
}) {
  const t = useTranslations("workbench");
  const request = useCallback(() => {
    if (canReset) start();
    else onEmpty();
  }, [canReset, onEmpty, start]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const combo = (event.metaKey || event.ctrlKey) && event.shiftKey;
      if (!combo || event.key.toLowerCase() !== "k") return;
      // Capture phase: the shell's ⌘K palette must not open on ⌘⇧K as well.
      event.preventDefault();
      event.stopPropagation();
      request();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [request]);

  return (
    <button
      type="button"
      onClick={request}
      className="cursor-pointer border-0 bg-transparent p-0 text-12 text-meta hover:text-ink"
    >
      {t("composer.reset")}
    </button>
  );
}

/**
 * The conversation itself: header, messages, composer. The full page frames it
 * with sessions and insights, the popover shows it alone.
 */
export function ChatConversation({ compact = false }: { compact?: boolean }) {
  const t = useTranslations("workbench");
  const sessionTitle = useSessionTitle();
  const chat = useChatSessionsCtx();
  const store = useStreamStore();
  const agents = useResource(() => listEnabledAgents(), []);
  const {
    activeId,
    activeSession,
    hydrating,
    deleteSession,
    clearMessages,
    mutateById,
    refreshProactive,
  } = chat;
  const [selectedSlug, setSelectedSlug] = useState<string>();
  const [resetResult, setResetResult] = useState<ResetResult | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { messages } = activeSession;
  const { isAtBottom, scrollToBottom } = useStickToBottom(scrollRef, [
    messages,
  ]);

  const record = store.get(activeId);
  const sending = isStreamActive(record);
  const noTurns = hasNoTurns(messages);
  const fallback = agents.data?.fallback_slug ?? undefined;
  const selected = selectedSlug ?? fallback;
  const pinned =
    activeSession.snapshot?.agentSlug ?? (noTurns ? undefined : selected);
  const direct = useMemo(
    () => latestMessageWith(messages, (entry) => entry.directLineSession),
    [messages],
  );

  // A routine created from a chat delivers into it on the server.
  useEffect(() => {
    if (!hydrating && activeId) refreshProactive(activeId);
  }, [hydrating, activeId, refreshProactive]);

  const send = useCallback(
    (text: string, answerVerbosity?: AnswerVerbosity): boolean => {
      if (hydrating) return false;
      const now = Date.now();
      const pendingId = newSessionId();
      const started = store.startTurn({
        sessionId: activeId,
        pendingMessageId: pendingId,
        message: text,
        ...(noTurns && selected ? { agentSlug: selected } : {}),
        ...(answerVerbosity ? { answerVerbosity } : {}),
      });
      if (!started) return false;
      mutateById(activeId, (session) => ({
        ...session,
        title: hasNoTurns(session.messages) ? deriveTitle(text) : session.title,
        messages: [
          ...stripStaleInteractives(session.messages),
          {
            id: newSessionId(),
            role: "user",
            content: text,
            startedAt: now,
            finishedAt: now,
          },
          {
            id: pendingId,
            role: "assistant",
            content: "",
            tools: [],
            startedAt: now,
            streaming: true,
          },
        ],
        updatedAt: now,
      }));
      scrollToBottom();
      return true;
    },
    [activeId, hydrating, mutateById, noTurns, scrollToBottom, selected, store],
  );

  const stop = useCallback(() => store.abort(activeId), [activeId, store]);
  const choose = useCallback((value: string) => void send(value), [send]);

  const discardAutoPromoted = useCallback(
    (messageId: string) => {
      mutateById(activeId, (session) => ({
        ...session,
        messages: session.messages.map((message) => {
          if (message.id !== messageId) return message;
          const { autoPromotedMkId: _dropped, ...rest } = message;
          return rest;
        }),
        updatedAt: Date.now(),
      }));
    },
    [activeId, mutateById],
  );

  const remove = (id: string) => {
    store.dismiss(id);
    void deleteSession(id);
  };

  const reset = async () => {
    store.abort(activeId);
    const outcome = await clearMessages(activeId);
    setResetResult(outcome === "not_loaded" ? "empty" : outcome);
  };

  const clearResetResult = useCallback(() => setResetResult(null), []);
  const noteEmpty = useCallback(() => setResetResult("empty"), []);

  const recovered = () => {
    store.patch(activeId, {
      agentUnavailableSlug: undefined,
      agentUnavailableReason: undefined,
    });
    mutateById(activeId, (session) => {
      const { snapshot: _dropped, ...rest } = session;
      return rest;
    });
  };

  const noOrchestrator =
    record?.agentUnavailableReason === "no_agents_active" ||
    (agents.data?.agents.length === 0 && !fallback);
  const unavailable =
    record?.agentUnavailableReason === "agent_unavailable"
      ? (record.agentUnavailableSlug ?? "")
      : undefined;

  return (
    <>
      <ChatHeader
        compact={compact}
        title={sessionTitle(activeSession.title)}
        pinned={pinned}
        agents={agents}
        selected={selected}
        onSelect={setSelectedSlug}
      />
      {noOrchestrator && <NoOrchestrator />}
      {unavailable !== undefined && (
        <AgentRecovery
          sessionId={activeId}
          slug={unavailable}
          onRecovered={recovered}
          onDelete={() => remove(activeId)}
        />
      )}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={scrollRef}
          className={cn(
            "flex min-h-0 flex-1 flex-col gap-18 overflow-y-auto",
            compact ? "-mx-16 px-16" : "-mx-28 px-28",
          )}
        >
          {messages.length === 0 && <EmptyChat hydrating={hydrating} />}
          {messages.map((message, index) =>
            message.role === "user" ? (
              <UserMessage key={message.id} message={message} />
            ) : (
              <AssistantMessage
                key={message.id}
                message={message as ChatMessage}
                disabled={sending || hydrating}
                onChoose={choose}
                onStop={stop}
                onDiscardAutoPromoted={discardAutoPromoted}
                onResize={
                  index === messages.length - 1 &&
                  resizableQuestionFor(messages, index) !== undefined
                    ? (level) => {
                        const question = resizableQuestionFor(messages, index);
                        if (question) send(question, level);
                      }
                    : undefined
                }
              />
            ),
          )}
        </div>
        {!isAtBottom && (
          <div className="absolute bottom-8 left-1/2 -translate-x-1/2">
            <Button size={32} iconRight="chevron-down" onClick={scrollToBottom}>
              {t("button.to_latest")}
            </Button>
          </div>
        )}
      </div>
      <Composer
        sessionId={activeId}
        agentName={pinned ?? selected ?? t("composer.default_agent")}
        direct={direct}
        sending={sending}
        hydrating={hydrating}
        resetResult={resetResult}
        onResetNoteDone={clearResetResult}
        onSend={send}
        onStop={stop}
        resetControl={
          <ConfirmAction
            level={1}
            tone="down"
            title={t("reset.title")}
            confirmLabel={t("reset.confirm")}
            onConfirm={reset}
            trigger={({ start }) => (
              <ResetControl
                start={start}
                canReset={!hydrating && messages.length > 0}
                onEmpty={noteEmpty}
              />
            )}
          >
            <span className="text-14 leading-[1.5] text-text">
              {t("reset.body")}
            </span>
          </ConfirmAction>
        }
      />
    </>
  );
}
