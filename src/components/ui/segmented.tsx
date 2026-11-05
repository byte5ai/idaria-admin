"use client";

import { type ReactNode, useLayoutEffect, useRef } from "react";

import { cn } from "@/lib/cn";

export type SegmentedOption<V extends string = string> = {
  value: V;
  label: ReactNode;
  /** Count behind the label, for filter rows. */
  count?: ReactNode;
  disabled?: boolean;
};

export type SegmentedProps<V extends string = string> = {
  options: readonly SegmentedOption<V>[];
  value: V;
  onChange?: (value: V) => void;
  "aria-label"?: string;
  /** Takes the full width; the options share it. */
  fill?: boolean;
  className?: string;
};

/** The selection stays on the button until the thumb has taken over. */
const SELECTED = [
  "border-line bg-lit font-medium text-ink shadow-lit",
  "group-data-[thumb]/segmented:border-transparent",
  "group-data-[thumb]/segmented:bg-transparent",
  "group-data-[thumb]/segmented:shadow-none",
].join(" ");

/** Mutually exclusive choice in one row: filters, modes, schedule type. */
export function Segmented<V extends string = string>({
  options,
  value,
  onChange,
  "aria-label": ariaLabel,
  fill = false,
  className,
}: SegmentedProps<V>) {
  const group = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);

  // On the DOM node: the thumb moves without a render of its own.
  useLayoutEffect(() => {
    const root = group.current;
    const light = thumb.current;
    if (!root || !light) return undefined;
    const place = () => {
      const target = root.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!target) {
        delete root.dataset.thumb;
        return;
      }
      light.style.width = `${target.offsetWidth}px`;
      light.style.height = `${target.offsetHeight}px`;
      light.style.transform = `translate(${target.offsetLeft}px, ${target.offsetTop}px)`;
      root.dataset.thumb = "";
    };
    place();
    // Only from the next frame on: the first placement must not fly in.
    const frame = requestAnimationFrame(() => {
      light.dataset.ready = "";
    });
    const observer = new ResizeObserver(place);
    Array.from(root.children).forEach((child) => {
      if (child !== light) observer.observe(child);
    });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [value, options]);

  return (
    <div
      ref={group}
      role="group"
      aria-label={ariaLabel}
      className={cn(
        "group/segmented relative flex-wrap gap-2 rounded-control border border-line bg-surface p-3",
        fill ? "flex w-full" : "inline-flex w-fit",
        className,
      )}
    >
      <span
        ref={thumb}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 rounded-menu border border-line bg-lit opacity-0 shadow-lit group-data-[thumb]/segmented:opacity-100 data-[ready]:transition-[transform,width,height] data-[ready]:duration-300 data-[ready]:ease-light"
      />
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            disabled={option.disabled}
            onClick={() => onChange?.(option.value)}
            className={cn(
              "relative inline-flex h-30 cursor-pointer items-center gap-10 rounded-menu border py-0 text-13 whitespace-nowrap transition-colors duration-150 ease-light disabled:cursor-default disabled:opacity-[.5]",
              fill ? "flex-auto justify-center px-8" : "px-12",
              selected
                ? SELECTED
                : "border-transparent bg-transparent font-normal text-text not-disabled:hover:text-ink",
            )}
          >
            {option.label}
            {option.count !== undefined && (
              <span className="text-12 text-meta tabular-nums">
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
