import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

import { type SignTone, StatusSign } from "./status";

export type PanePad = 10 | 14 | 16 | 18 | 20;

const HEAD_PAD: Record<PanePad, string> = {
  10: "px-10 py-14",
  14: "p-14",
  16: "px-16 py-14",
  18: "px-18 py-14",
  20: "px-20 py-14",
};

const BODY_PAD: Record<PanePad, string> = {
  10: "p-10",
  14: "p-14",
  16: "p-16",
  18: "p-18",
  20: "p-20",
};

const BODY_GAP = {
  6: "gap-6",
  8: "gap-8",
  10: "gap-10",
  12: "gap-12",
  16: "gap-16",
};

export type PaneProps = {
  title?: ReactNode;
  /** Second line in the head. */
  description?: ReactNode;
  /** Right side of the head. */
  actions?: ReactNode;
  /** Status sign before the title. */
  tone?: SignTone;
  /** 20 for main panes, 16 for small ones, 18 for error panes. */
  pad?: PanePad;
  /** Gap between direct children of the body. */
  gap?: keyof typeof BODY_GAP;
  /** No body padding, for tables and trace lists. The head then uses 14. */
  flush?: boolean;
  /** In the light: for what is waiting on a decision. */
  lit?: boolean;
  className?: string;
  children?: ReactNode;
};

/** The surface everything in a screen sits on. */
export function Pane({
  title,
  description,
  actions,
  tone,
  pad = 20,
  gap = 16,
  flush,
  lit,
  className,
  children,
}: PaneProps) {
  return (
    <section
      className={cn(
        "box-content min-w-0 overflow-hidden rounded-panel border border-line shadow-lit",
        lit ? "glass-lit" : "glass",
        className,
      )}
    >
      {title !== undefined && (
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-12 border-b border-b-line",
            HEAD_PAD[flush ? 14 : pad],
          )}
        >
          <div className="flex min-w-0 flex-col gap-2">
            <h3 className="m-0 flex items-center gap-8 text-17 font-medium tracking-[-0.2px] text-ink">
              {tone && <StatusSign tone={tone} />}
              {title}
            </h3>
            {description && (
              <span className="text-13 text-meta">{description}</span>
            )}
          </div>
          {actions && (
            <div className="flex flex-wrap items-center gap-8">{actions}</div>
          )}
        </div>
      )}
      <div
        className={cn(
          "flex flex-col",
          flush ? "-mb-1 gap-0 p-0" : [BODY_GAP[gap], BODY_PAD[pad]].join(" "),
        )}
      >
        {children}
      </div>
    </section>
  );
}

/** Marginal knowledge such as metadata: no surface, only a line above. */
export function SideSection({
  title,
  children,
}: {
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="box-content flex min-w-0 flex-col gap-10 border-t border-t-line pt-14">
      <h3 className="m-0 text-13 font-medium text-meta">{title}</h3>
      {children}
    </section>
  );
}

/** Tile on `surface`, for grids of plugins and similar. Not in the light. */
export function Card({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <article
      className={cn(
        "glass box-content flex min-w-0 flex-col gap-12 rounded-panel border border-line p-16",
        className,
      )}
    >
      {children}
    </article>
  );
}

/** Instructions or background on `surface`, inside panes and dialogs. */
export function Callout({
  title,
  children,
}: {
  title?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-6 rounded-control border border-line bg-surface px-14 py-12">
      {title && <span className="text-13 font-medium text-ink">{title}</span>}
      <span className="text-13 leading-[1.55] text-text">{children}</span>
    </div>
  );
}
