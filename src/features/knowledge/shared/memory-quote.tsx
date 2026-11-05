"use client";

import type { ReactNode } from "react";

/** The memory a confirmation is about, quoted in the dialog. */
export function Quote({ children }: { children: ReactNode }) {
  return (
    <blockquote className="m-0 rounded-control border border-line bg-surface px-14 py-12 text-14 leading-[1.5] text-ink">
      {children}
    </blockquote>
  );
}

export function clip(text: string, length = 140): string {
  return text.length > length ? `${text.slice(0, length)}…` : text;
}
