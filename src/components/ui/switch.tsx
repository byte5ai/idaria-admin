"use client";

import { type ReactNode, useId } from "react";

import { cn } from "@/lib/cn";

export type SwitchProps = {
  checked: boolean;
  onChange?: (checked: boolean) => void;
  label?: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  id?: string;
  /** Needed when `label` is not a plain string. */
  "aria-label"?: string;
  className?: string;
};

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled,
  id,
  "aria-label": ariaLabel,
  className,
}: SwitchProps) {
  const ownId = useId();
  const buttonId = id ?? ownId;
  const descriptionId = description ? `${buttonId}-description` : undefined;
  const toggle = (
    <button
      id={buttonId}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel ?? (typeof label === "string" ? label : undefined)}
      aria-describedby={descriptionId}
      disabled={disabled}
      onClick={() => onChange?.(!checked)}
      className={cn(
        "flex h-24 w-40 shrink-0 cursor-pointer items-center rounded-pill border-0 p-3 transition-colors duration-150 ease-light disabled:cursor-default disabled:opacity-[.5]",
        checked
          ? "justify-end bg-primary not-disabled:hover:opacity-80"
          : "justify-start bg-line-strong not-disabled:hover:bg-dim",
      )}
    >
      <span
        className={cn(
          "box-content block h-18 w-18 rounded-pill",
          checked ? "bg-ground" : "bg-lit",
        )}
      />
    </button>
  );

  if (!label) return toggle;

  return (
    <div className={cn("flex items-center gap-12", className)}>
      {toggle}
      <div className="flex flex-col gap-2">
        {/* A label for the button: clicking the text toggles too. */}
        <label
          htmlFor={buttonId}
          className={cn(
            "text-14 text-ink",
            disabled ? "cursor-default" : "cursor-pointer",
          )}
        >
          {label}
        </label>
        {description && (
          <span id={descriptionId} className="text-13 text-meta">
            {description}
          </span>
        )}
      </div>
    </div>
  );
}
