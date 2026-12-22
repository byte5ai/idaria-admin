"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { DegradedSection, ErrorBlock } from "@/components/ui";
import { ApiError } from "@/lib/core/api";

export function statusOf(error: unknown): number | null {
  return error instanceof ApiError ? error.status : null;
}

/** The kernel takes the developer endpoints only over its own loopback interface. */
export function isLoopbackOnly(error: unknown): boolean {
  return error instanceof ApiError && error.code === "dev.loopback_only";
}

export function isServiceMissing(error: unknown): boolean {
  const status = statusOf(error);
  return status === 404 || status === 503 || isLoopbackOnly(error);
}

function loginHref(): string {
  if (typeof window === "undefined") return "/login";
  const { pathname, search } = window.location;
  return `/login?return=${encodeURIComponent(pathname + search)}`;
}

export type SourceFailureProps = {
  error: unknown;
  /** Name of the source. */
  title: ReactNode;
  /** Set this when a 404, 503 or `dev.loopback_only` means the service is absent, not broken. */
  unavailable?: ReactNode;
  onRetry?: () => void;
};

/** Expired session, missing service and real fault are three different things. */
export function SourceFailure({
  error,
  title,
  unavailable,
  onRetry,
}: SourceFailureProps) {
  const t = useTranslations("knowledge");
  const status = statusOf(error);

  if (status === 401) {
    return (
      <ErrorBlock
        title={title}
        what={t("session.expired")}
        todo={t("session.expired_todo")}
        action={{ label: t("session.sign_in"), href: loginHref() }}
      />
    );
  }
  if (unavailable && isServiceMissing(error)) {
    return (
      <DegradedSection title={title} reason={unavailable} onRetry={onRetry} />
    );
  }
  if (status === 403) {
    return (
      <ErrorBlock
        error={error}
        title={title}
        what={t("session.forbidden")}
        todo={t("session.forbidden_todo")}
      />
    );
  }
  return <ErrorBlock error={error} title={title} onRetry={onRetry} />;
}
