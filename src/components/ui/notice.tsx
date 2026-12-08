"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

import { Icon, type IconName } from "./icon";
import { IconButton } from "./icon-button";

export type NoticeTone = "down" | "warn" | "info";

const ICON: Record<
  NoticeTone,
  { name: "warning" | "help"; className: string }
> = {
  down: { name: "warning", className: "text-status-danger" },
  warn: { name: "warning", className: "text-status-warning" },
  info: { name: "help", className: "text-text" },
};

export type NoticeProps = {
  tone: NoticeTone;
  /** Replaces the tone's icon; the tone keeps its color. */
  icon?: IconName;
  title: ReactNode;
  /** Explanation below the title. */
  children?: ReactNode;
  /** Buttons (`size={32}`) or text links. */
  actions?: ReactNode;
  onDismiss?: () => void;
  /** Overrides „Später“. */
  dismissLabel?: string;
  /** Off for content that changes while it is read (a polled run): no live
   *  region, so it is not announced again on every update. */
  live?: boolean;
  className?: string;
};

export function InlineNotice({
  tone,
  icon: iconName,
  title,
  children,
  actions,
  onDismiss,
  dismissLabel,
  live = true,
  className,
}: NoticeProps) {
  const t = useTranslations("global");
  const icon = ICON[tone];
  return (
    <div
      role={live ? "status" : undefined}
      className={cn(
        "glass-lit flex items-start gap-12 rounded-12 border border-line px-16 py-14 shadow-lit",
        className,
      )}
    >
      <span className="mt-2">
        <Icon
          name={iconName ?? icon.name}
          size={16}
          className={icon.className}
        />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <span className="text-14 font-medium text-ink">{title}</span>
        {children && (
          <span className="text-14 leading-[1.5] text-text">{children}</span>
        )}
        {actions && <div className="mt-6 flex flex-wrap gap-8">{actions}</div>}
      </div>
      {onDismiss && (
        <IconButton
          icon="x"
          label={dismissLabel ?? t("notice.later")}
          onClick={onDismiss}
        />
      )}
    </div>
  );
}

/**
 * Notice at the top of a page. Only the gravest platform state belongs here.
 * Only what is not urgent can be dismissed, so `down` never offers it.
 */
export function PageNotice({ onDismiss, tone, ...rest }: NoticeProps) {
  return (
    <InlineNotice
      tone={tone}
      onDismiss={tone === "down" ? undefined : onDismiss}
      {...rest}
    />
  );
}

/** Stack of page notices. */
export function PageNotices({ children }: { children: ReactNode }) {
  return (
    <div
      data-page-notices
      className="flex min-w-0 flex-col gap-10 empty:hidden"
    >
      {children}
    </div>
  );
}
