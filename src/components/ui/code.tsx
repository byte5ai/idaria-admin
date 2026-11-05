import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

const SIZE = { 11: "text-11", 12: "text-12", 13: "text-13" };
const COLOR = {
  ink: "text-ink",
  text: "text-text",
  meta: "text-meta",
};

type MonoProps = {
  size?: keyof typeof SIZE;
  color?: keyof typeof COLOR;
  className?: string;
  children: ReactNode;
};

/** IDs, slugs, hashes, cron expressions, time codes. */
export function Code({
  size = 13,
  color = "ink",
  className,
  children,
}: MonoProps) {
  return (
    <code
      className={cn(
        "bg-transparent font-mono",
        SIZE[size],
        COLOR[color],
        className,
      )}
    >
      {children}
    </code>
  );
}

/** Mono as a plain label, for numbers and codes outside running values. */
export function Mono({
  size = 13,
  color = "ink",
  className,
  children,
}: MonoProps) {
  return (
    <span className={cn("font-mono", SIZE[size], COLOR[color], className)}>
      {children}
    </span>
  );
}

/**
 * Editor surface: hard and opaque in both themes, so its text is a fixed
 * light value, not `ink`.
 */
export function Pre({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <pre
      className={cn(
        "m-0 overflow-x-auto rounded-editor border border-line scroll-shadow-x-card bg-web-card px-14 py-12 font-mono text-[12.5px] leading-[1.6] whitespace-pre text-(--light-neutral)",
        className,
      )}
    >
      {children}
    </pre>
  );
}
