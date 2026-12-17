"use client";

import {
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  useId,
} from "react";

import { cn } from "@/lib/cn";

import { useFieldControl } from "./field";
import { Icon, type IconName } from "./icon";

const FRAME =
  "flex items-center gap-8 rounded-control border bg-lit py-0 transition-colors duration-150 ease-light hover:border-line-strong focus-within:border-ink focus-within:ring-focus has-disabled:opacity-[.5]";

const INPUT =
  "min-w-0 flex-1 border-0 bg-transparent px-2 text-ink outline-none disabled:cursor-default";

export type TextInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "size"
> & {
  /** IDs, URLs, slugs, hosts: mono at 13 px. */
  mono?: boolean;
  /** Leading 14 px icon. */
  icon?: IconName;
  /** Trailing content inside the frame. */
  trailing?: ReactNode;
  invalid?: boolean;
  /** Shows the focus state without focus, for static dialogs. */
  focused?: boolean;
  /** Goes on the frame, for example a width like `w-120`. */
  className?: string;
  ref?: Ref<HTMLInputElement>;
};

export function TextInput({
  mono,
  icon,
  trailing,
  invalid,
  focused,
  className,
  id,
  type = "text",
  ref,
  "aria-describedby": ariaDescribedBy,
  ...rest
}: TextInputProps) {
  const control = useFieldControl({
    id,
    invalid,
    "aria-describedby": ariaDescribedBy,
  });

  return (
    <div
      className={cn(
        FRAME,
        "h-42 px-12",
        control.invalid
          ? "border-status-danger"
          : focused
            ? "border-ink ring-focus"
            : "border-line-strong",
        className,
      )}
    >
      {icon && <Icon name={icon} size={14} className="text-meta" />}
      <input
        ref={ref}
        id={control.id}
        type={type}
        aria-invalid={control.invalid || undefined}
        aria-describedby={control.describedBy}
        className={cn(INPUT, "h-40", mono ? "font-mono text-13" : "text-14")}
        {...rest}
      />
      {trailing}
    </div>
  );
}

export type SearchInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "size" | "type" | "aria-label"
> & {
  /** Accessible name, also used as the placeholder unless one is set. */
  label: string;
  ref?: Ref<HTMLInputElement>;
};

/** Search box of filter rows. Boards set `w-280` or `w-300`. */
export function SearchInput({
  label,
  placeholder,
  className,
  id,
  ref,
  ...rest
}: SearchInputProps) {
  const generated = useId();
  const inputId = id ?? generated;
  return (
    <div
      className={cn(
        FRAME,
        "h-36 max-w-full border-line-strong px-10",
        className,
      )}
    >
      <label htmlFor={inputId} className="flex">
        <Icon name="search" size={14} className="text-meta" />
      </label>
      <input
        ref={ref}
        id={inputId}
        type="search"
        aria-label={label}
        placeholder={placeholder ?? label}
        className={cn(INPUT, "h-34 text-14")}
        {...rest}
      />
    </div>
  );
}
