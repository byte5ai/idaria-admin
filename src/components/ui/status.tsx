import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

export type StatusTone = "ok" | "warn" | "down" | "neutral" | "rest";
export type SignTone = "ok" | "warn" | "down";

const SIGN: Record<SignTone, string> = {
  ok: "bg-status-success",
  warn: "bg-status-warning",
  down: "bg-status-danger",
};

const TEXT: Record<SignTone, string> = {
  ok: "text-status-success",
  warn: "text-status-warning",
  down: "text-status-danger",
};

const SIZE = {
  12: "text-12 font-normal",
  13: "text-13 font-normal",
  15: "text-15 font-medium",
};

/** Warnings and errors stand out in weight as well as color. */
const ATTENTION = {
  12: "text-12 font-medium",
  13: "text-13 font-medium",
  15: "text-15 font-medium",
};

/** The 6 px status sign. It is the only colored mark in the system. */
export function StatusSign({ tone }: { tone: SignTone }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "box-content inline-block h-6 w-6 shrink-0 rounded-pill",
        SIGN[tone],
      )}
    />
  );
}

export type StatusProps = {
  tone: StatusTone;
  size?: keyof typeof SIZE;
  className?: string;
  children: ReactNode;
};

/** Status is a word, never a badge. Neutral and rest carry no sign. */
export function Status({ tone, size = 13, className, children }: StatusProps) {
  if (tone === "neutral") {
    return (
      <span
        className={cn(SIZE[size], "whitespace-nowrap text-text", className)}
      >
        {children}
      </span>
    );
  }
  if (tone === "rest") {
    return (
      <span
        className={cn(
          size === 13 ? "text-13" : SIZE[size],
          "whitespace-nowrap text-meta",
          className,
        )}
      >
        {children}
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex items-center gap-7 whitespace-nowrap",
        tone === "ok" ? SIZE[size] : ATTENTION[size],
        TEXT[tone],
        className,
      )}
    >
      <StatusSign tone={tone} />
      {children}
    </span>
  );
}
