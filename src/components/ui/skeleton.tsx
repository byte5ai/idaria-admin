import type { CSSProperties } from "react";

import { cn } from "@/lib/cn";

export type SkeletonProps = {
  /** Height in px. Boards use 14 for titles and 12 for text lines. */
  height?: number;
  /** Any CSS width: `"50%"`, `120`. */
  width?: CSSProperties["width"];
  className?: string;
};

/** Placeholder where the shape is known. Skeletons replace spinners. */
export function Skeleton({
  height = 12,
  width = "100%",
  className,
}: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      style={{ height, width }}
      className={cn(
        "box-content animate-skeleton rounded-small bg-line",
        className,
      )}
    />
  );
}

/** The card skeleton from the boards: title line and two text lines. */
export function SkeletonLines() {
  return (
    <div className="flex min-w-0 flex-col gap-12">
      <Skeleton height={14} width="50%" />
      <Skeleton />
      <Skeleton width="80%" />
    </div>
  );
}
