"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { streamBuilderTurn } from "@/lib/core/api";
import type {
  BuilderTurnEvent,
  JsonPatch,
  SpecBusCause,
  TranscriptEntry,
} from "@/lib/core/builder-types";

import {
  type ChatFailure,
  failureFromEvent,
  failureFromThrown,
} from "./chat-failure";

export type ToolItem = {
  kind: "tool";
  key: string;
  useId: string;
  toolId: string;
  input: unknown;
  output: string | null;
  isError: boolean | null;
  durationMs: number | null;
};

export type BuilderChatItem =
  | { kind: "message"; key: string; role: "user" | "assistant"; text: string }
  | ToolItem
  | {
      kind: "spec_patch";
      key: string;
      patches: JsonPatch[];
      cause: SpecBusCause;
    }
  | { kind: "slot_patch"; key: string; slotKey: string; cause: SpecBusCause }
  | { kind: "lint"; key: string; issueCount: number; cause: SpecBusCause };

export type TurnStatusKey =
  | "preparing"
  | "reading"
  | "configuring"
  | "teaching"
  | "waiting_choice"
  | "working"
  | "checking"
  | "thinking"
  | "formulating"
  | "busy";

export type TurnStats = {
  isLive: boolean;
  toolCount: number;
  patchSpecCount: number;
  fillSlotCount: number;
  totalLatencyMs: number;
};

export type TurnLiveness = {
  sinceLastActivityMs: number;
  iteration: number;
  toolCallsThisIter: number;
  phase?: "thinking" | "streaming" | "tool_running" | "idle";
  tokensThisIter?: number;
};

export type TurnUsage = { inputTokens: number; cacheReadInputTokens: number };

function statusFor(event: BuilderTurnEvent): TurnStatusKey | null {
  switch (event.type) {
    case "turn_started":
      return "reading";
    case "tool_use":
      if (event.toolId === "patch_spec") return "configuring";
      if (event.toolId === "fill_slot") return "teaching";
      if (event.toolId === "ask_user_choice") return "waiting_choice";
      return "working";
    case "slot_patch":
      return "teaching";
    case "spec_patch":
      return "configuring";
    case "lint_result":
      return "checking";
    case "heartbeat":
      if (event.phase === "thinking") return "thinking";
      if (event.phase === "streaming") return "formulating";
      if (event.phase === "tool_running") return "busy";
      return null;
    default:
      return null;
  }
}

function seedItems(transcript: readonly TranscriptEntry[]): BuilderChatItem[] {
  return transcript.map((entry, index) => ({
    kind: "message",
    key: `init-${index}`,
    role: entry.role,
    text: entry.content,
  }));
}

function completeTool<T extends { kind: string }>(
  items: readonly T[],
  event: {
    useId: string;
    output: string;
    isError: boolean;
    durationMs: number;
  },
): T[] {
  const next = [...items];
  for (let index = next.length - 1; index >= 0; index -= 1) {
    const item = next[index] as unknown as ToolItem;
    if (item.kind === "tool" && item.useId === event.useId && !item.output) {
      next[index] = {
        ...item,
        output: event.output,
        isError: event.isError,
        durationMs: event.durationMs,
      } as unknown as T;
      break;
    }
  }
  return next;
}

export { completeTool };

/**
 * One streaming builder turn at a time. Lives in the workspace shell, so a
 * running turn survives switching modes or sections.
 */
export function useBuilderTurn({
  draftId,
  model,
  transcript,
  onSettled,
  onMutation,
}: {
  draftId: string;
  model: string;
  transcript: readonly TranscriptEntry[];
  /** The turn ended, in whatever way. */
  onSettled: () => void;
  /** The agent changed the spec or a slot. */
  onMutation: () => void;
}) {
  const [items, setItems] = useState(() => seedItems(transcript));
  const [input, setInput] = useState("");
  const [inflight, setInflight] = useState(false);
  const [failure, setFailure] = useState<ChatFailure | null>(null);
  const [status, setStatus] = useState<TurnStatusKey>("preparing");
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [stats, setStats] = useState<TurnStats | null>(null);
  const [liveness, setLiveness] = useState<TurnLiveness | null>(null);
  const [tokensPerSec, setTokensPerSec] = useState(0);
  const [usage, setUsage] = useState<TurnUsage | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const counterRef = useRef(0);
  const echoRef = useRef<string | null>(null);
  const inflightRef = useRef(false);

  const nextKey = useCallback((prefix: string) => {
    counterRef.current += 1;
    return `${prefix}-${counterRef.current}`;
  }, []);

  useEffect(() => () => abortRef.current?.abort(), []);

  const applyEvent = useCallback(
    (event: BuilderTurnEvent) => {
      const friendly = statusFor(event);
      if (friendly) setStatus(friendly);
      switch (event.type) {
        case "turn_started":
          setStats({
            isLive: true,
            toolCount: 0,
            patchSpecCount: 0,
            fillSlotCount: 0,
            totalLatencyMs: 0,
          });
          setLiveness(null);
          setTokensPerSec(0);
          setUsage(null);
          return;
        case "heartbeat":
          setLiveness({
            sinceLastActivityMs: event.sinceLastActivityMs,
            iteration: event.currentIteration,
            toolCallsThisIter: event.toolCallsThisIter,
            ...(event.phase ? { phase: event.phase } : {}),
            ...(typeof event.tokensStreamedThisIter === "number"
              ? { tokensThisIter: event.tokensStreamedThisIter }
              : {}),
          });
          return;
        case "stream_token_chunk":
          setTokensPerSec(event.tokensPerSec);
          setLiveness((current) =>
            current
              ? { ...current, tokensThisIter: event.cumulativeOutputTokens }
              : current,
          );
          return;
        case "iteration_usage":
          setUsage({
            inputTokens: event.inputTokens,
            cacheReadInputTokens: event.cacheReadInputTokens,
          });
          return;
        case "turn_done":
          setStats((current) =>
            current ? { ...current, isLive: false } : current,
          );
          return;
        case "chat_message":
          if (event.role === "user" && echoRef.current === event.text) {
            echoRef.current = null;
            return;
          }
          setItems((current) => [
            ...current,
            {
              kind: "message",
              key: nextKey("msg"),
              role: event.role,
              text: event.text,
            },
          ]);
          return;
        case "tool_use":
          setItems((current) => [
            ...current,
            {
              kind: "tool",
              key: nextKey("tool"),
              useId: event.useId,
              toolId: event.toolId,
              input: event.input,
              output: null,
              isError: null,
              durationMs: null,
            },
          ]);
          return;
        case "tool_result":
          setStats((current) =>
            current
              ? {
                  ...current,
                  totalLatencyMs: current.totalLatencyMs + event.durationMs,
                  toolCount: current.toolCount + 1,
                  patchSpecCount:
                    current.patchSpecCount +
                    (event.toolId === "patch_spec" ? 1 : 0),
                  fillSlotCount:
                    current.fillSlotCount +
                    (event.toolId === "fill_slot" ? 1 : 0),
                }
              : current,
          );
          setItems((current) => completeTool(current, event));
          return;
        case "spec_patch":
          setItems((current) => [
            ...current,
            {
              kind: "spec_patch",
              key: nextKey("spec"),
              patches: event.patches,
              cause: event.cause,
            },
          ]);
          if (event.cause === "agent") onMutation();
          return;
        case "slot_patch":
          setItems((current) => [
            ...current,
            {
              kind: "slot_patch",
              key: nextKey("slot"),
              slotKey: event.slotKey,
              cause: event.cause,
            },
          ]);
          if (event.cause === "agent") onMutation();
          return;
        case "lint_result":
          setItems((current) => [
            ...current,
            {
              kind: "lint",
              key: nextKey("lint"),
              issueCount: event.issues.length,
              cause: event.cause,
            },
          ]);
          return;
        default:
      }
    },
    [nextKey, onMutation],
  );

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || inflightRef.current) return;
      const controller = new AbortController();
      abortRef.current = controller;
      inflightRef.current = true;
      echoRef.current = message;
      setFailure(null);
      setInflight(true);
      setStatus("preparing");
      setStartedAt(Date.now());
      setInput("");
      setItems((current) => [
        ...current,
        {
          kind: "message",
          key: nextKey("msg"),
          role: "user",
          text: message,
        },
      ]);

      const consume = async () => {
        for await (const event of streamBuilderTurn(draftId, message, {
          model,
          signal: controller.signal,
        })) {
          applyEvent(event);
          if (event.type === "turn_done") return;
          if (event.type === "error") {
            setFailure(failureFromEvent(event.code, event.message));
            return;
          }
        }
      };

      await consume()
        .then(() => undefined)
        .catch((cause: unknown) => {
          if (!controller.signal.aborted) {
            setFailure(failureFromThrown(cause));
          }
        })
        .finally(() => {
          inflightRef.current = false;
          abortRef.current = null;
          setInflight(false);
          setStartedAt(null);
          setLiveness(null);
          setTokensPerSec(0);
          onSettled();
        });
    },
    [applyEvent, draftId, model, nextKey, onSettled],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  /** Adopts a transcript that grew elsewhere, for example in another tab. */
  const adoptTranscript = useCallback((entries: readonly TranscriptEntry[]) => {
    if (inflightRef.current) return;
    setItems((current) => {
      const known = current.filter((item) => item.kind === "message").length;
      return entries.length > known ? seedItems(entries) : current;
    });
  }, []);

  const addUserLine = useCallback(
    (text: string) =>
      setItems((current) => [
        ...current,
        { kind: "message", key: nextKey("msg"), role: "user", text },
      ]),
    [nextKey],
  );

  return {
    items,
    input,
    setInput,
    inflight,
    failure,
    setFailure,
    status,
    startedAt,
    stats,
    liveness,
    tokensPerSec,
    usage,
    send,
    stop,
    adoptTranscript,
    addUserLine,
  };
}

export type BuilderTurn = ReturnType<typeof useBuilderTurn>;
