import type { ReactNode } from "react";

/** Count that asks for attention, for example in navigation entries. */
export function Counter({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-pill bg-line-strong px-7 py-1 text-11 leading-16 font-semibold text-ink tabular-nums">
      {children}
    </span>
  );
}
