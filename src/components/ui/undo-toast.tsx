"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef } from "react";

import { cn } from "@/lib/cn";

import { Button } from "./button";
import { StatusSign } from "./status";

export type UndoToastProps = {
  /** What just happened, in one short sentence. */
  message: ReactNode;
  onUndo?: () => void;
  /** Overrides „Rückgängig“. */
  undoLabel?: string;
  /** Called when the time is up. */
  onExpire?: () => void;
  /** Time to undo in ms. `0` keeps the toast until the owner removes it. */
  duration?: number;
  /** Pins it to the bottom right of the window. Otherwise it stays in flow. */
  floating?: boolean;
  className?: string;
};

/** Level 0 of the safeguards: act right away, offer the way back. */
export function UndoToast({
  message,
  onUndo,
  undoLabel,
  onExpire,
  duration = 8000,
  floating,
  className,
}: UndoToastProps) {
  const t = useTranslations("global");
  const onExpireRef = useRef(onExpire);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    if (duration <= 0) return undefined;
    const timer = window.setTimeout(() => onExpireRef.current?.(), duration);
    return () => window.clearTimeout(timer);
  }, [duration]);

  return (
    <div
      role="status"
      className={cn(
        "inline-flex items-center gap-12 rounded-12 border border-line-strong bg-lit py-10 pr-12 pl-16 text-14 text-ink shadow-lit",
        floating && "fixed right-24 bottom-24 z-50 animate-condense",
        className,
      )}
    >
      <StatusSign tone="ok" />
      <span>{message}</span>
      {onUndo && (
        <Button variant="ghost" size={32} onClick={onUndo}>
          {undoLabel ?? t("button.undo")}
        </Button>
      )}
    </div>
  );
}
