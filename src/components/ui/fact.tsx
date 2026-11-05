import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

/** Label above a value. Grid cell of detail views and dialogs. */
export function Fact({
  label,
  children,
}: {
  label: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <span className="text-12 text-meta">{label}</span>
      <span className="text-14 wrap-anywhere text-ink">{children}</span>
    </div>
  );
}

export function FactGrid({
  columns = 2,
  children,
}: {
  columns?: 2 | 3 | 4;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "grid gap-x-24 gap-y-14",
        columns === 2 && "grid-cols-[repeat(2,minmax(0,1fr))]",
        columns === 3 && "grid-cols-[repeat(3,minmax(0,1fr))]",
        columns === 4 && "grid-cols-[repeat(4,minmax(0,1fr))]",
      )}
    >
      {children}
    </div>
  );
}

/** Label left, value right, line below. */
export function KeyValueRow({
  label,
  children,
}: {
  label: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex justify-between gap-16 border-b border-b-line px-0 py-7">
      <span className="text-13 text-meta">{label}</span>
      <span className="text-right text-14 text-ink">{children}</span>
    </div>
  );
}

/** Row of a plain list: mark, title with subline, status on the right. */
export function ListRow({
  leading,
  title,
  subtitle,
  trailing,
}: {
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-12 border-b border-b-line px-0 py-9">
      {leading}
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-14 text-ink">{title}</span>
        {subtitle && <span className="text-12 text-meta">{subtitle}</span>}
      </div>
      {trailing}
    </div>
  );
}

const METRIC = {
  22: "text-22",
  24: "text-24 tracking-[-0.4px]",
  28: "text-28",
  32: "text-32 tracking-[-0.6px]",
};

/** Large light number or short value. */
export function Metric({
  size = 28,
  children,
}: {
  size?: keyof typeof METRIC;
  children: ReactNode;
}) {
  return (
    <span className={cn("font-light text-ink tabular-nums", METRIC[size])}>
      {children}
    </span>
  );
}
