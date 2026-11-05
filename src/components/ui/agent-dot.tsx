"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useId, useLayoutEffect, useRef } from "react";

import { cn } from "@/lib/cn";

export type AgentDotProps = {
  /** 22 by default, 18 in dense lists. */
  size?: 22 | 18;
  /** Soft halo while omadia computes. */
  thinking?: boolean;
  /** Overrides „omadia arbeitet“. */
  label?: string;
};

/** The dot is omadia. Use it only where omadia itself is working. */
export function AgentDot({ size = 22, thinking = true, label }: AgentDotProps) {
  const t = useTranslations("global");
  const id = useId();
  return (
    <svg
      role="img"
      aria-label={label ?? t("agent.working")}
      width={size}
      height={size}
      viewBox="0 0 22 22"
      className={cn(
        "shrink-0 overflow-visible",
        size === 22 ? "h-22 w-22" : "h-18 w-18",
      )}
    >
      <defs>
        <radialGradient id={id}>
          <stop offset="0" stopColor="var(--ink)" stopOpacity="0.45" />
          <stop offset="1" stopColor="var(--ink)" stopOpacity="0" />
        </radialGradient>
      </defs>
      {thinking && (
        <circle
          cx="11"
          cy="11"
          r="10"
          fill={`url(#${id})`}
          className="animate-halo"
        />
      )}
      <circle cx="11" cy="11" r="3.5" fill="var(--ink)" />
    </svg>
  );
}

export type AgentRailProps = {
  /** List rows. The dot stands beside the row at `active`. */
  rows: readonly ReactNode[];
  /** Row omadia works on now. `-1` before start, `rows.length` when finished. */
  active: number;
  thinking?: boolean;
  label?: string;
  className?: string;
};

/**
 * The 24 px gutter beside a list. The dot runs from row to row and its trail
 * shows what is done.
 */
export function AgentRail({
  rows,
  active,
  thinking = true,
  label,
  className,
}: AgentRailProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const trailRef = useRef<HTMLDivElement>(null);
  const running = active >= 0 && active < rows.length;

  useLayoutEffect(() => {
    const root = rootRef.current;
    const dot = dotRef.current;
    const trail = trailRef.current;
    if (!root || !dot || !trail) return;
    const items = root.querySelectorAll<HTMLElement>("[data-rail-row]");
    const row = items[Math.min(active, rows.length - 1)];
    const center = row ? row.offsetTop + row.offsetHeight / 2 : 0;
    const end = active >= rows.length ? root.offsetHeight : center;
    dot.style.transform = `translateY(${center - 11}px)`;
    trail.style.height = active < 0 ? "0px" : `${end}px`;
  }, [active, rows.length]);

  return (
    <div ref={rootRef} className={cn("relative flex flex-col", className)}>
      <div
        ref={trailRef}
        aria-hidden="true"
        className="absolute top-0 left-11 h-0 w-1 bg-text transition-[height] duration-450 ease-light"
      />
      <div
        ref={dotRef}
        className={cn(
          "absolute top-0 left-1 h-22 w-22 transition-transform duration-450 ease-light",
          !running && "invisible",
        )}
      >
        <AgentDot thinking={thinking} label={label} />
      </div>
      {rows.map((row, index) => (
        <div key={index} data-rail-row className="min-w-0 pl-24">
          {row}
        </div>
      ))}
    </div>
  );
}
