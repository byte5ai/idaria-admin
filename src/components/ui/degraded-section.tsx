"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Stack } from "./layout";
import { Pane } from "./pane";
import { TextLink } from "./text-link";

export type DegradedSectionProps = {
  /** Name of the data source. */
  title: ReactNode;
  /** Why it is missing, and that the rest is current. */
  reason?: ReactNode;
  onRetry?: () => void;
  /** Overrides „Erneut laden“. */
  retryLabel?: ReactNode;
  /** Overrides „Status nicht verfügbar“. */
  label?: ReactNode;
};

/** One source failed. This is not „empty“: the state is unknown. */
export function DegradedSection({
  title,
  reason,
  onRetry,
  retryLabel,
  label,
}: DegradedSectionProps) {
  const t = useTranslations("global");
  return (
    <Pane pad={16} gap={8}>
      <Stack>
        <span className="text-13 leading-[1.45] text-meta">{title}</span>
        <span className="text-15 text-meta">
          {label ?? t("status.not_available")}
        </span>
        {reason && (
          <span className="text-13 leading-[1.45] text-meta">{reason}</span>
        )}
        {onRetry && (
          <TextLink icon="refresh" onClick={onRetry} className="self-start">
            {retryLabel ?? t("button.retry")}
          </TextLink>
        )}
      </Stack>
    </Pane>
  );
}

/** Inline form for a single value whose source failed. */
export function NotAvailable({ label }: { label?: ReactNode }) {
  const t = useTranslations("global");
  return (
    <span className="text-13 text-meta">
      {label ?? t("status.not_available")}
    </span>
  );
}

export type EmptyStateProps = {
  /** Name of the area. */
  title?: ReactNode;
  /** The statement: „Noch keine“. */
  message: ReactNode;
  hint?: ReactNode;
  /** First step, usually a `TextLink` with `icon="plus"`. */
  action?: ReactNode;
};

/** Nothing there yet, and that is not an error. */
export function EmptyState({ title, message, hint, action }: EmptyStateProps) {
  return (
    <Pane pad={16} gap={8}>
      <Stack>
        {title && (
          <span className="text-13 leading-[1.45] text-meta">{title}</span>
        )}
        <span className="text-15 text-ink">{message}</span>
        {hint && (
          <span className="text-13 leading-[1.45] text-meta">{hint}</span>
        )}
        {/* Its own width: a button must not stretch across the pane. */}
        {action && <div className="self-start">{action}</div>}
      </Stack>
    </Pane>
  );
}
