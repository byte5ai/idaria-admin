import Link from "next/link";
import type { MouseEventHandler, ReactNode } from "react";

import { cn } from "@/lib/cn";

import { Icon, type IconName } from "./icon";

const BASE =
  "inline-flex items-center gap-6 text-13 font-medium whitespace-nowrap text-ink no-underline decoration-line-strong underline-offset-4 not-disabled:hover:underline not-disabled:hover:opacity-100";

export type TextLinkProps = {
  /** Link target. Without it, the action renders as a button. */
  href?: string;
  onClick?: MouseEventHandler<HTMLElement>;
  /** Trailing icon: `arrow-right`, `plus`, `undo`, `refresh`, `external`, `help`. */
  icon?: IconName;
  external?: boolean;
  disabled?: boolean;
  className?: string;
  /** For a link that opens and closes something (rendered as a button). */
  "aria-expanded"?: boolean;
  "aria-controls"?: string;
  children: ReactNode;
};

export function TextLink({
  href,
  onClick,
  icon,
  external,
  disabled,
  className,
  "aria-expanded": ariaExpanded,
  "aria-controls": ariaControls,
  children,
}: TextLinkProps) {
  const content = (
    <>
      {children}
      {icon && <Icon name={icon} size={13} />}
    </>
  );

  if (href && !disabled) {
    if (external) {
      return (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          onClick={onClick}
          className={cn(BASE, className)}
        >
          {content}
        </a>
      );
    }
    return (
      <Link href={href} onClick={onClick} className={cn(BASE, className)}>
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-expanded={ariaExpanded}
      aria-controls={ariaControls}
      className={cn(
        BASE,
        "cursor-pointer disabled:cursor-default disabled:opacity-[.5]",
        className,
      )}
    >
      {content}
    </button>
  );
}
