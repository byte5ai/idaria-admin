"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { CopyButton } from "./copy-value";
import { Divider, Row, Stack } from "./layout";
import { Status, type StatusTone } from "./status";
import { TextLink } from "./text-link";
import { formatClock, useNow } from "./use-now";

export const DEVICE_CODE_STATES = [
  "running",
  "success",
  "expired",
  "denied",
  "failed",
] as const;

export type DeviceCodeState = (typeof DEVICE_CODE_STATES)[number];

const TONE: Record<DeviceCodeState, StatusTone> = {
  running: "neutral",
  success: "ok",
  expired: "warn",
  denied: "rest",
  failed: "down",
};

/** One of the five states as a status word. */
export function DeviceCodeStatus({
  state,
  label,
}: {
  state: DeviceCodeState;
  label?: ReactNode;
}) {
  const t = useTranslations("global");
  return <Status tone={TONE[state]}>{label ?? t(`device.${state}`)}</Status>;
}

export type DeviceCodeFlowProps = {
  /** Why and where the code is entered. */
  message: ReactNode;
  code: string;
  verificationUrl: string;
  /** Shown text of the link. Defaults to the URL. */
  verificationLabel?: ReactNode;
  /** End of validity in ms. Shows a live countdown. */
  expiresAt?: number;
  /** Fixed remaining time instead of `expiresAt`. */
  expiresIn?: string;
  /** Polled every `pollIntervalMs`, until a final state comes back. */
  onPoll?: () => Promise<DeviceCodeState>;
  pollIntervalMs?: number;
  /** Called once with the final state. */
  onSettled?: (state: DeviceCodeState) => void;
  /** State from outside. Overrides the polled state. */
  state?: DeviceCodeState;
  /** Replaces the status row. */
  statusRow?: ReactNode;
  /** Note below. */
  footnote?: ReactNode;
};

/**
 * Code, link, countdown, polling on its own. Same form for GitHub, Teams
 * tenant, ChatGPT subscription and MCP OAuth. Put it into a `Pane`.
 */
export function DeviceCodeFlow({
  message,
  code,
  verificationUrl,
  verificationLabel,
  expiresAt,
  expiresIn,
  onPoll,
  pollIntervalMs = 5000,
  onSettled,
  state,
  statusRow,
  footnote,
}: DeviceCodeFlowProps) {
  const t = useTranslations("global");
  const [polled, setPolled] = useState<DeviceCodeState>("running");
  const now = useNow(1000, Boolean(expiresAt));
  const timedOut = expiresAt !== undefined && now !== null && now >= expiresAt;
  const current =
    state ?? (timedOut && polled === "running" ? "expired" : polled);
  const settled = current !== "running";

  const pollRef = useRef(onPoll);
  const settledRef = useRef(onSettled);
  useEffect(() => {
    pollRef.current = onPoll;
    settledRef.current = onSettled;
  }, [onPoll, onSettled]);

  useEffect(() => {
    if (settled || !pollRef.current) return undefined;
    const timer = window.setInterval(() => {
      void pollRef
        .current?.()
        .then((next) => {
          setPolled(next);
          return next;
        })
        .catch(() => setPolled("failed"));
    }, pollIntervalMs);
    return () => window.clearInterval(timer);
  }, [settled, pollIntervalMs]);

  useEffect(() => {
    if (settled) settledRef.current?.(current);
  }, [settled, current]);

  const remaining =
    expiresIn ??
    (expiresAt !== undefined && now !== null
      ? formatClock((expiresAt - now) / 1000)
      : undefined);

  return (
    <Stack>
      <p className="m-0 text-14 leading-[1.5] text-text">{message}</p>
      <div className="flex flex-wrap items-center gap-12">
        <code className="font-mono text-30 tracking-[4px] text-ink">
          {code}
        </code>
        <CopyButton value={code} />
      </div>
      <Row gap={18}>
        <TextLink href={verificationUrl} external icon="external">
          {verificationLabel ?? verificationUrl}
        </TextLink>
        {remaining && !settled && (
          <span className="text-13 leading-[1.45] text-meta">
            {t("device.expires_in")}{" "}
            <span className="text-ink tabular-nums">{remaining}</span>
          </span>
        )}
      </Row>
      <Divider />
      {statusRow ?? (
        <Row gap={18} aria-live="polite">
          <DeviceCodeStatus state={current} />
        </Row>
      )}
      {footnote && (
        <span className="text-13 leading-[1.45] text-meta">{footnote}</span>
      )}
    </Stack>
  );
}
