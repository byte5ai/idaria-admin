"use client";

import {
  createContext,
  type InputHTMLAttributes,
  type ReactNode,
  useContext,
  useId,
} from "react";

import { cn } from "@/lib/cn";

import { CheckText } from "./check-text";

type GroupValue = {
  name: string;
  value: string | undefined;
  onChange: ((value: string) => void) | undefined;
  disabled: boolean;
};

const RadioContext = createContext<GroupValue | null>(null);

export type RadioGroupProps = {
  /** Heading of the group. */
  label?: ReactNode;
  value?: string;
  onChange?: (value: string) => void;
  name?: string;
  disabled?: boolean;
  /** Needed without a visible `label`. */
  "aria-label"?: string;
  /** Gap between the rows. */
  gap?: 8 | 10;
  className?: string;
  children: ReactNode;
};

/** Arrow keys and focus come from the native radio inputs. */
export function RadioGroup({
  label,
  value,
  onChange,
  name,
  disabled = false,
  "aria-label": ariaLabel,
  gap = 10,
  className,
  children,
}: RadioGroupProps) {
  const generated = useId();
  const labelId = `${generated}-label`;
  return (
    <RadioContext.Provider
      value={{ name: name ?? generated, value, onChange, disabled }}
    >
      <div
        role="radiogroup"
        aria-label={ariaLabel}
        aria-labelledby={label ? labelId : undefined}
        className={cn(
          "flex min-w-0 flex-col",
          gap === 8 ? "gap-8" : "gap-10",
          className,
        )}
      >
        {label && (
          <span id={labelId} className="text-13 font-medium text-meta">
            {label}
          </span>
        )}
        {children}
      </div>
    </RadioContext.Provider>
  );
}

export type RadioProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "children"
> & {
  value: string;
  label: ReactNode;
  description?: ReactNode;
};

export function Radio({
  value,
  label,
  description,
  disabled,
  className,
  onChange,
  ...rest
}: RadioProps) {
  const group = useContext(RadioContext);
  const isDisabled = disabled || group?.disabled;
  const controlled = group
    ? { checked: group.value === value, name: group.name }
    : {};

  return (
    <label
      className={cn(
        "relative flex items-start gap-10",
        isDisabled
          ? "cursor-default opacity-[.5]"
          : "group/choice cursor-pointer",
        className,
      )}
    >
      <input
        type="radio"
        value={value}
        disabled={isDisabled}
        className="peer sr-only"
        onChange={(event) => {
          onChange?.(event);
          group?.onChange?.(value);
        }}
        {...controlled}
        {...rest}
      />
      {/* The selection is a square: nothing but the agent is a filled dot. */}
      <span
        aria-hidden="true"
        className="mt-1 inline-flex h-18 w-18 shrink-0 items-center justify-center rounded-pill transition-colors duration-150 ease-light [border:1.5px_solid_var(--line-strong)] group-hover/choice:[border-color:var(--ink)] peer-checked:[border:1.5px_solid_var(--ink)] peer-focus-visible:ring-focus peer-focus-visible:outline-1 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-ink peer-checked:[&>span]:block"
      >
        <span className="box-content hidden h-8 w-8 rounded-editor bg-primary" />
      </span>
      <CheckText label={label} description={description} />
    </label>
  );
}
