"use client";

import { useTranslations } from "next-intl";
import {
  type KeyboardEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { Code, IconButton, InlineNotice, TextLink } from "@/components/ui";
import { steerActiveTurn } from "@/lib/core/api";
import type { DirectLineSessionState } from "@/lib/core/chat-sessions";
import { isSendKey } from "@/lib/core/composer-keys";

import { DIRECT_LINE_EXIT, STEER_MAX_LENGTH } from "./chat-model";

const NOTICE_MS = 4000;
const PARTIAL_NOTICE_MS = 10_000;

export type ResetResult = "cleared" | "partial" | "empty";
type SteerNotice = "sent" | "ended" | "too_long";

/** Fades a transient note after a while. */
function useExpiring<T>(ms: number, onExpire?: () => void) {
  const [value, setValue] = useState<T | null>(null);
  const expire = useRef(onExpire);
  useEffect(() => {
    expire.current = onExpire;
  }, [onExpire]);
  useEffect(() => {
    if (value === null) return undefined;
    const timer = window.setTimeout(() => {
      setValue(null);
      expire.current?.();
    }, ms);
    return () => window.clearTimeout(timer);
  }, [ms, value]);
  return [value, setValue] as const;
}

function ResetNote({
  result,
  onDone,
}: {
  result: ResetResult;
  onDone: () => void;
}) {
  const t = useTranslations("workbench");
  const ms = result === "partial" ? PARTIAL_NOTICE_MS : NOTICE_MS;
  useEffect(() => {
    const timer = window.setTimeout(onDone, ms);
    return () => window.clearTimeout(timer);
  }, [ms, onDone]);
  if (result === "partial") {
    return (
      <InlineNotice tone="warn" title={t("reset.partial_title")}>
        {t("reset.partial_body")}
      </InlineNotice>
    );
  }
  return (
    <span role="status" className="text-12 text-meta">
      {t(result === "cleared" ? "reset.cleared" : "reset.empty")}
    </span>
  );
}

export function Composer({
  sessionId,
  agentName,
  direct,
  sending,
  hydrating,
  resetResult,
  onResetNoteDone,
  onSend,
  onStop,
  resetControl,
}: {
  sessionId: string;
  agentName: string;
  direct: DirectLineSessionState | undefined;
  sending: boolean;
  hydrating: boolean;
  resetResult: ResetResult | null;
  onResetNoteDone: () => void;
  /** False when the store refused the turn; the text then stays. */
  onSend: (text: string) => boolean;
  onStop: () => void;
  resetControl: React.ReactNode;
}) {
  const t = useTranslations("workbench");
  const [text, setText] = useState("");
  const [steering, setSteering] = useState(false);
  const [notice, setNotice] = useExpiring<SteerNotice>(NOTICE_MS);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const trimmed = text.trim();
  const live = direct?.active && direct.label ? direct.label : undefined;

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${input.scrollHeight}px`;
  }, [text]);

  const send = () => {
    if (!trimmed || hydrating) return;
    if (onSend(trimmed)) setText("");
    inputRef.current?.focus();
  };

  const steer = async () => {
    if (!trimmed || steering) return;
    if (trimmed.length > STEER_MAX_LENGTH) {
      setNotice("too_long");
      return;
    }
    setSteering(true);
    setNotice(null);
    await steerActiveTurn(sessionId, trimmed)
      .then((outcome) => {
        if (outcome === "applied") setText("");
        setNotice(outcome === "applied" ? "sent" : "ended");
        return outcome;
      })
      .catch(() => setNotice("ended"));
    setSteering(false);
    inputRef.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!isSendKey(event)) return;
    event.preventDefault();
    if (sending) void steer();
    else send();
  };

  // The board sets `#agent` in mono, which a native placeholder cannot do.
  const richPlaceholder = !sending && !live && text.length === 0;
  let placeholder = t("composer.placeholder", { agent: agentName });
  if (sending) placeholder = t("composer.steer_placeholder");
  else if (live)
    placeholder = t("composer.direct_placeholder", { label: live });

  return (
    <div className="flex flex-col gap-6">
      {live && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-12 text-13 text-text"
        >
          <span>{t("direct.active", { label: live })}</span>
          <TextLink
            disabled={sending || hydrating}
            onClick={() => onSend(DIRECT_LINE_EXIT)}
          >
            {t("direct.exit")}
          </TextLink>
        </div>
      )}
      {sending && (
        <span role="status" className="text-12 text-meta">
          {t(notice ? `steer.${notice}` : "steer.hint")}
        </span>
      )}
      {resetResult && (
        <ResetNote result={resetResult} onDone={onResetNoteDone} />
      )}
      <div className="flex items-center gap-8 rounded-12 border border-line-strong bg-lit py-8 pr-8 pl-14 transition-colors duration-150 ease-light focus-within:border-ink focus-within:ring-focus">
        <div className="relative flex min-w-0 flex-1">
          {richPlaceholder && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden text-15 leading-[1.45] text-ellipsis whitespace-nowrap text-meta"
            >
              {t.rich("composer.placeholder_rich", {
                agent: agentName,
                code: (chunks) => (
                  <Code size={13} color="meta">
                    {chunks}
                  </Code>
                ),
              })}
            </span>
          )}
          <textarea
            ref={inputRef}
            rows={1}
            aria-label={t("composer.label")}
            aria-placeholder={richPlaceholder ? placeholder : undefined}
            disabled={hydrating}
            value={text}
            placeholder={richPlaceholder ? undefined : placeholder}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onKeyDown}
            className="max-h-200 min-w-0 flex-1 resize-none overflow-y-auto border-0 bg-transparent p-0 text-15 leading-[1.45] text-ink outline-none placeholder:text-meta"
          />
        </div>
        {sending ? (
          <>
            <IconButton
              icon="arrow-right"
              label={t("composer.steer")}
              disabled={!trimmed || steering}
              onClick={() => void steer()}
            />
            <IconButton
              icon="pause"
              label={t("button.stop")}
              onClick={onStop}
            />
          </>
        ) : (
          <IconButton
            icon="arrow-right"
            label={t("composer.send")}
            disabled={!trimmed || hydrating}
            onClick={send}
          />
        )}
      </div>
      <span className="text-12 text-meta">
        {t("composer.keys")} · {resetControl}
      </span>
    </div>
  );
}
