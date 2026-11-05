import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";

import { cn } from "@/lib/cn";

import { Icon, type IconName } from "./icon";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = 40 | 32;

const BASE =
  "inline-flex cursor-pointer items-center justify-center gap-8 rounded-control border py-0 font-medium whitespace-nowrap transition-colors duration-150 ease-light disabled:cursor-default disabled:opacity-[.5]";

const SIZE: Record<ButtonSize, string> = {
  40: "h-40 px-16 text-14",
  32: "h-32 px-12 text-13",
};

const VARIANT: Record<ButtonVariant, string> = {
  primary:
    "border-ink bg-primary text-on-primary not-disabled:hover:opacity-80",
  secondary: "border-line-strong bg-lit text-ink not-disabled:hover:border-ink",
  ghost:
    "border-transparent bg-transparent text-text not-disabled:hover:bg-lit not-disabled:hover:text-ink",
  danger:
    "border-line-strong bg-transparent text-status-danger not-disabled:hover:border-status-danger",
};

export type ButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children"
> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  iconRight?: IconName;
  /** Renders a link. A disabled or loading button stays a button. */
  href?: string;
  /** Opens `href` in a new tab. */
  external?: boolean;
  /** Blocks the button while its job runs. There is no spinner by design. */
  loading?: boolean;
  ref?: Ref<HTMLButtonElement>;
  children?: ReactNode;
};

export function Button({
  variant = "secondary",
  size = 40,
  icon,
  iconRight,
  href,
  external,
  loading,
  disabled,
  className,
  type = "button",
  children,
  ref,
  ...rest
}: ButtonProps) {
  const classes = cn(BASE, SIZE[size], VARIANT[variant], className);
  const content = (
    <>
      {icon && <Icon name={icon} size={14} />}
      {children}
      {iconRight && <Icon name={iconRight} size={14} />}
    </>
  );

  if (href && !disabled && !loading) {
    if (external) {
      return (
        <a href={href} target="_blank" rel="noreferrer" className={classes}>
          {content}
        </a>
      );
    }
    return (
      <Link href={href} className={classes}>
        {content}
      </Link>
    );
  }

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={classes}
      {...rest}
    >
      {content}
    </button>
  );
}
