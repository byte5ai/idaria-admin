import type { ButtonHTMLAttributes, Ref } from "react";

import { cn } from "@/lib/cn";

import { Icon, type IconName } from "./icon";

export type IconButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children" | "aria-label"
> & {
  icon: IconName;
  /** Accessible name. Icon buttons have no visible text. */
  label: string;
  size?: 32 | 26;
  /** Active means light: surface `lit` with a `line` border. */
  active?: boolean;
  ref?: Ref<HTMLButtonElement>;
};

const SIZE = { 32: "h-32 w-32", 26: "h-26 w-26" };

export function IconButton({
  icon,
  label,
  size = 32,
  active,
  className,
  type = "button",
  ref,
  ...rest
}: IconButtonProps) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      aria-pressed={active}
      className={cn(
        "inline-flex shrink-0 cursor-pointer items-center justify-center rounded-menu border text-text transition-colors duration-150 ease-light not-disabled:hover:bg-lit not-disabled:hover:text-ink disabled:cursor-default disabled:opacity-[.5]",
        SIZE[size],
        active
          ? "border-line bg-lit text-ink"
          : "border-transparent bg-transparent",
        className,
      )}
      {...rest}
    >
      <Icon name={icon} size={16} />
    </button>
  );
}
