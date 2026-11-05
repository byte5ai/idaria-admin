import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

const SIZE = {
  28: "h-28 w-28 rounded-menu border border-line bg-surface text-11",
  30: "h-30 w-30 rounded-menu bg-line-strong text-12",
  36: "h-36 w-36 rounded-[9px] border border-line-strong bg-surface text-12",
  40: "h-40 w-40 rounded-control border border-line-strong bg-surface text-13",
  52: "h-52 w-52 rounded-control border border-line-strong bg-surface text-13",
};

/** Square with initials for plugins, people and orchestrators. Never a circle. */
export function Monogram({
  size = 40,
  children,
}: {
  size?: keyof typeof SIZE;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "box-content inline-flex shrink-0 items-center justify-center font-semibold text-ink",
        SIZE[size],
      )}
    >
      {children}
    </span>
  );
}
