"use client";

import {
  type InputHTMLAttributes,
  type ReactNode,
  useEffect,
  useRef,
} from "react";

import { cn } from "@/lib/cn";

import { CheckText } from "./check-text";
import { Icon } from "./icon";

export type CheckboxProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "children"
> & {
  label?: ReactNode;
  description?: ReactNode;
  /** Partly selected, for a table's select-all box. */
  indeterminate?: boolean;
  /** Needed without a visible `label`. */
  "aria-label"?: string;
};

export function Checkbox({
  label,
  description,
  indeterminate = false,
  className,
  disabled,
  checked,
  defaultChecked,
  ...rest
}: CheckboxProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (inputRef.current) inputRef.current.indeterminate = indeterminate;
  }, [indeterminate]);

  return (
    <label
      className={cn(
        "relative flex items-start gap-10",
        disabled
          ? "cursor-default opacity-[.5]"
          : "group/choice cursor-pointer",
        className,
      )}
    >
      <input
        ref={inputRef}
        type="checkbox"
        disabled={disabled}
        checked={checked}
        defaultChecked={defaultChecked}
        className="peer sr-only"
        {...rest}
      />
      <span
        aria-hidden="true"
        className="mt-1 inline-flex h-18 w-18 shrink-0 items-center justify-center rounded-[5px] bg-transparent text-ground transition-colors duration-150 ease-light [border:1.5px_solid_var(--line-strong)] group-hover/choice:[border-color:var(--ink)] peer-checked:bg-primary peer-checked:[border:1.5px_solid_var(--ink)] peer-indeterminate:bg-primary peer-indeterminate:[border:1.5px_solid_var(--ink)] peer-focus-visible:ring-focus peer-focus-visible:outline-1 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-ink peer-checked:[&>.check]:block peer-indeterminate:[&>.dash]:block"
      >
        <Icon
          name="check"
          size={12}
          strokeWidth={2}
          className="check hidden text-ground"
        />
        <span className="dash box-content hidden h-2 w-8 bg-ground" />
      </span>
      {label && <CheckText label={label} description={description} />}
    </label>
  );
}
