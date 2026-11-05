"use client";

import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

/** Keep in step with `unfold-out` in globals.css. */
export const UNFOLD_EXIT_MS = 170;

/**
 * Opens and closes its content by height. Keep it mounted for the exit with
 * `useExitPresence(open, UNFOLD_EXIT_MS)`.
 */
export function Unfold({
  open,
  appear = true,
  className,
  children,
}: {
  open: boolean;
  /** Off for content that is open from the start, like the active nav group. */
  appear?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const motion = open ? (appear ? "in" : undefined) : "out";
  return (
    <div
      data-unfold={motion}
      className={cn("grid", className)}
      onAnimationEnd={(event) => {
        // Settled content must not be clipped: menus and focus rings overflow.
        if (event.target === event.currentTarget && open) {
          event.currentTarget.removeAttribute("data-unfold");
        }
      }}
    >
      <div className="min-h-0 min-w-0">{children}</div>
    </div>
  );
}
