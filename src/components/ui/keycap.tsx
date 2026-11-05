import type { ReactNode } from "react";

/** One keyboard key or shortcut: `⌘K`, `esc`. */
export function Keycap({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded-keycap border border-line bg-keycap px-6 py-1 font-sans text-12 leading-16 font-medium text-meta">
      {children}
    </kbd>
  );
}
