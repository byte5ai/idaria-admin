"use client";

import type { Ref, TextareaHTMLAttributes } from "react";

import { cn } from "@/lib/cn";

import { useFieldControl } from "./field";

export type TextAreaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  /** Hosts, code, JSON: mono at 13 px. */
  mono?: boolean;
  invalid?: boolean;
  /** Same surface as `Pre`: an editable block of code, 240 high. */
  editor?: boolean;
  ref?: Ref<HTMLTextAreaElement>;
};

export function TextArea({
  mono,
  invalid,
  editor,
  className,
  id,
  rows = 3,
  ref,
  "aria-describedby": ariaDescribedBy,
  ...rest
}: TextAreaProps) {
  const control = useFieldControl({
    id,
    invalid,
    "aria-describedby": ariaDescribedBy,
  });

  return (
    <textarea
      ref={ref}
      id={control.id}
      rows={rows}
      aria-invalid={control.invalid || undefined}
      aria-describedby={control.describedBy}
      className={cn(
        "w-full resize-y border transition-colors duration-150 ease-light outline-none hover:border-line-strong focus:border-ink focus:ring-focus disabled:opacity-[.5]",
        editor
          ? "h-240 rounded-editor bg-web-card px-14 py-12 font-mono text-[12.5px] leading-[1.6] whitespace-pre text-(--light-neutral)"
          : "rounded-control bg-lit px-12 py-10 leading-[1.55] text-ink",
        !editor && (mono ? "font-mono text-13" : "text-14"),
        control.invalid
          ? "border-status-danger"
          : editor
            ? "border-line"
            : "border-line-strong",
        className,
      )}
      {...rest}
    />
  );
}
