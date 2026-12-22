"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  getPreviewStatus,
  refreshPreview,
  streamPreviewTurn,
} from "@/lib/core/api";
import type {
  BuildErrorRow,
  CodegenIssueRow,
  PreviewStreamEvent,
  TranscriptEntry,
} from "@/lib/core/builder-types";

import {
  type ChatFailure,
  failureFromEvent,
  failureFromThrown,
} from "./chat-failure";
import { completeTool, type ToolItem } from "./use-builder-turn";

export type PreviewBuildItem = {
  kind: "build";
  key: string;
  phase: "building" | "ok" | "failed";
  reason?: string;
  buildN?: number;
  errors?: readonly BuildErrorRow[];
  codegenIssues?: readonly CodegenIssueRow[];
};

export type PreviewChatItem =
  | { kind: "message"; key: string; role: "user" | "assistant"; text: string }
  /** The preview model refused the turn; it ends without an answer. */
  | { kind: "declined"; key: string }
  | ToolItem
  | PreviewBuildItem;

export type PreviewBuildEvent = Extract<
  PreviewStreamEvent,
  { type: "build_status" }
>;

export function seedItems(
  transcript: readonly TranscriptEntry[],
): PreviewChatItem[] {
  return transcript.flatMap((entry, index): PreviewChatItem[] => {
    const key = `init-${index}`;
    const message: PreviewChatItem = {
      kind: "message",
      key,
      role: entry.role,
      text: entry.content,
    };
    return entry.status === "declined"
      ? [message, { kind: "declined", key: `${key}-declined` }]
      : [message];
  });
}

/** A question from the generated agent, answered with a new turn. */
export function parseChoiceInput(input: unknown) {
  if (typeof input !== "object" || input === null) return null;
  const { question, options, rationale } = input as Record<string, unknown>;
  if (typeof question !== "string" || !question || !Array.isArray(options)) {
    return null;
  }
  const parsed = options.flatMap((raw) => {
    const { value, label } = (raw ?? {}) as Record<string, unknown>;
    return typeof value === "string" && typeof label === "string"
      ? [{ value, label }]
      : [];
  });
  if (parsed.length === 0) return null;
  return {
    question,
    options: parsed,
    ...(typeof rationale === "string" && rationale ? { rationale } : {}),
  };
}

export function usePreviewTurn({
  draftId,
  transcript,
  onBuild,
  onRebuilt,
  onCredentialMissing,
}: {
  draftId: string;
  transcript: readonly TranscriptEntry[];
  onBuild: (event: PreviewBuildEvent) => void;
  onRebuilt: (buildN: number) => void;
  onCredentialMissing: (key: string) => void;
}) {
  const [items, setItems] = useState(() => seedItems(transcript));
  const [input, setInput] = useState("");
  const [inflight, setInflight] = useState(false);
  const [failure, setFailure] = useState<ChatFailure | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [rebuilding, setRebuilding] = useState(false);
  const [rebuilt, setRebuilt] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const counterRef = useRef(0);
  const echoRef = useRef<string | null>(null);
  const inflightRef = useRef(false);

  const nextKey = useCallback((prefix: string) => {
    counterRef.current += 1;
    return `${prefix}-${counterRef.current}`;
  }, []);

  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    if (rebuilt === null) return undefined;
    const timer = window.setTimeout(() => setRebuilt(null), 4000);
    return () => window.clearTimeout(timer);
  }, [rebuilt]);

  const fail = useCallback(
    (next: ChatFailure | null) => {
      setFailure(next);
      if (next?.kind === "credential_missing" && next.key !== null) {
        onCredentialMissing(next.key);
      }
    },
    [onCredentialMissing],
  );

  const applyEvent = useCallback(
    (event: PreviewStreamEvent) => {
      switch (event.type) {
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
        case "turn_declined":
          setItems((current) => [
            ...current,
            { kind: "declined", key: `declined-${event.turnId}` },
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
          setItems((current) => completeTool(current, event));
          return;
        case "build_status": {
          onBuild(event);
          const item: PreviewBuildItem = {
            kind: "build",
            key: nextKey("build"),
            phase: event.phase,
            ...(event.reason !== undefined ? { reason: event.reason } : {}),
            ...(event.buildN !== undefined ? { buildN: event.buildN } : {}),
            ...(event.errors ? { errors: event.errors } : {}),
            ...(event.codegenIssues
              ? { codegenIssues: event.codegenIssues }
              : {}),
          };
          setItems((current) => {
            const index = current.findLastIndex(
              (entry) => entry.kind === "build" && entry.phase === "building",
            );
            if (index === -1 || event.phase === "building") {
              return [...current, item];
            }
            const next = [...current];
            next[index] = item;
            return next;
          });
          return;
        }
        default:
      }
    },
    [nextKey, onBuild],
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
        let missingSetupKey: string | undefined;
        for await (const event of streamPreviewTurn(draftId, message, {
          signal: controller.signal,
        })) {
          applyEvent(event);
          if (event.type === "turn_done") return;
          if (event.type === "build_status") {
            missingSetupKey = event.missingSetupKey;
          }
          if (event.type === "error") {
            fail(failureFromEvent(event.code, event.message, missingSetupKey));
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
        });
    },
    [applyEvent, draftId, fail, nextKey],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const rebuild = useCallback(async () => {
    setFailure(null);
    setRebuilt(null);
    setRebuilding(true);
    await refreshPreview(draftId)
      .then((result) => {
        setRebuilt(result.buildN);
        onRebuilt(result.buildN);
        return result;
      })
      .catch(async (cause: unknown) => {
        const thrown = failureFromThrown(cause);
        if (thrown.kind !== "credential_missing") return fail(thrown);
        // The refusal names no field, the status of the build does.
        const key = await getPreviewStatus(draftId)
          .then((status) => status.missingSetupKey ?? null)
          .catch(() => null);
        fail({ ...thrown, key });
      })
      .finally(() => setRebuilding(false));
  }, [draftId, fail, onRebuilt]);

  return {
    items,
    input,
    setInput,
    inflight,
    failure,
    startedAt,
    rebuilding,
    rebuilt,
    send,
    stop,
    rebuild,
  };
}

export type PreviewTurn = ReturnType<typeof usePreviewTurn>;
