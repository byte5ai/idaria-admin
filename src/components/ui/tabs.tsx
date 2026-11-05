"use client";

import Link from "next/link";
import { type KeyboardEvent, type ReactNode, useRef } from "react";

import { cn } from "@/lib/cn";

export type TabItem<V extends string = string> = {
  value: V;
  label: ReactNode;
  /** Number behind the label. */
  count?: ReactNode;
  /** Route tab. Without it, `onChange` switches the panel. */
  href?: string;
  disabled?: boolean;
};

export type TabsProps<V extends string = string> = {
  items: readonly TabItem<V>[];
  value: V;
  onChange?: (value: V) => void;
  "aria-label"?: string;
  className?: string;
};

const TAB =
  "mr-22 -mb-1 inline-flex h-40 cursor-pointer items-center gap-8 border-0 border-b-2 bg-transparent px-2 py-0 text-14 whitespace-nowrap no-underline disabled:cursor-default disabled:opacity-[.5]";

export function Tabs<V extends string = string>({
  items,
  value,
  onChange,
  "aria-label": ariaLabel,
  className,
}: TabsProps<V>) {
  const listRef = useRef<HTMLDivElement>(null);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const enabled = items.filter((item) => !item.disabled);
    const current = enabled.findIndex((item) => item.value === value);
    const targets: Record<string, number> = {
      ArrowRight: (current + 1) % enabled.length,
      ArrowLeft: (current - 1 + enabled.length) % enabled.length,
      Home: 0,
      End: enabled.length - 1,
    };
    const target = enabled[targets[event.key] ?? -1];
    if (!target) return;
    event.preventDefault();
    onChange?.(target.value);
    listRef.current
      ?.querySelector<HTMLElement>(`[data-tab="${target.value}"]`)
      ?.focus();
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={onKeyDown}
      className={cn("flex flex-wrap border-b border-b-line", className)}
    >
      {items.map((item) => {
        const selected = item.value === value;
        const classes = cn(
          TAB,
          selected
            ? "border-b-ink font-medium text-ink"
            : "border-b-transparent font-normal text-text hover:text-ink",
        );
        const shared = {
          role: "tab",
          "aria-selected": selected,
          "data-tab": item.value,
          tabIndex: selected ? 0 : -1,
          className: classes,
        };
        const content = (
          <>
            {item.label}
            {item.count !== undefined && (
              <span className="text-12 font-normal text-meta tabular-nums">
                {item.count}
              </span>
            )}
          </>
        );
        return item.href ? (
          <Link key={item.value} href={item.href} {...shared}>
            {content}
          </Link>
        ) : (
          <button
            key={item.value}
            type="button"
            disabled={item.disabled}
            onClick={() => onChange?.(item.value)}
            {...shared}
          >
            {content}
          </button>
        );
      })}
    </div>
  );
}
