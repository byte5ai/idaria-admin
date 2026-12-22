"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { ApiError } from "@/lib/core/api";
import { serverErrorMessage } from "@/lib/core/api-error-message";
import { resolveErrorHelp } from "@/lib/core/error-help";
import { PROXY_MAX_BODY_BYTES } from "@/lib/core/proxy-body-limit";
import { supportDetail } from "@/lib/core/scan-failure";

import { Button } from "./button";
import { Pre } from "./code";
import { Row, Stack } from "./layout";
import { Pane } from "./pane";
import { TextLink } from "./text-link";

export type ErrorAction = {
  label: ReactNode;
  href?: string;
  onClick?: () => void;
};

export type ErrorBlockProps = {
  /** `ApiError` or any thrown value. Its code picks the text. */
  error?: unknown;
  /** Puts the block into a pane with this title and a `down` sign. */
  title?: ReactNode;
  /** What happened. Overrides the text resolved from `error`. */
  what?: ReactNode;
  /** What to do now. Overrides the text resolved from `error`. */
  todo?: ReactNode;
  /** The jump to where it can be fixed. */
  action?: ErrorAction;
  onRetry?: () => void;
  /** Link „Was bedeutet das?“. */
  helpHref?: string;
  /** Raw detail for support. Defaults to code, status and server message. */
  details?: string;
  supportId?: string;
  /** The body was over the proxy's limit, although `error` does not say so. */
  tooLarge?: boolean;
  className?: string;
};

function readSupportId(error: unknown): string | undefined {
  if (!(error instanceof ApiError)) return undefined;
  try {
    const body = JSON.parse(error.body) as Record<string, unknown> | null;
    const id =
      body?.["supportId"] ?? body?.["support_id"] ?? body?.["correlationId"];
    return typeof id === "string" ? id : undefined;
  } catch {
    return undefined;
  }
}

function rawDetail(error: unknown): string | undefined {
  if (error === undefined || error === null) return undefined;
  if (error instanceof ApiError) {
    const head = [error.code, `HTTP ${error.status}`]
      .filter(Boolean)
      .join(" · ");
    const message = supportDetail(serverErrorMessage(error) ?? error.message);
    return `${head} ${message}`;
  }
  return supportDetail(error);
}

/** What happened, what to do, the jump. Raw detail only on request. */
export function ErrorBlock({
  error,
  title,
  what,
  todo,
  action,
  onRetry,
  helpHref,
  details,
  supportId,
  tooLarge: knownTooLarge = false,
  className,
}: ErrorBlockProps) {
  const t = useTranslations("global");

  const code = error instanceof ApiError ? error.code : null;
  // The helper asks for keys rooted at `errorHelp`; ours live in `global`.
  const help = resolveErrorHelp(knownTooLarge ? null : code, (key) =>
    t(key.replace(/^errorHelp\./, "error_help.")),
  );
  // A body over the proxy's limit never reaches the middleware: the admin UI
  // answers 413 `upload.too_large` itself (`middleware-proxy.ts`).
  const tooLarge =
    knownTooLarge ||
    (error instanceof ApiError &&
      (error.code === "upload.too_large" || error.status === 413));
  const fallback = tooLarge
    ? t("error.too_large", {
        size: Math.floor(PROXY_MAX_BODY_BYTES / (1024 * 1024)),
      })
    : error instanceof ApiError
      ? t("error.http_status", { status: error.status })
      : t("error.unknown_failure");

  const headline = what ?? help?.what ?? fallback;
  const nextStep =
    todo ?? help?.next ?? (tooLarge ? t("error.too_large_next") : undefined);
  const jump =
    action ??
    (help?.actionHref
      ? { label: t("error.open_fix"), href: help.actionHref }
      : undefined);
  const raw = details ?? rawDetail(error);
  const id = supportId ?? readSupportId(error);
  const showActions = Boolean(jump || onRetry || helpHref);

  const content = (
    <Stack className={title === undefined ? className : undefined}>
      <div role="alert" className="flex flex-col gap-4">
        <span className="text-15 font-medium text-ink">{headline}</span>
        {nextStep && (
          <span className="text-14 leading-[1.5] text-text">{nextStep}</span>
        )}
      </div>
      {showActions && (
        <Row>
          {jump && (
            <Button
              size={32}
              href={jump.href}
              onClick={jump.onClick}
              iconRight="arrow-right"
            >
              {jump.label}
            </Button>
          )}
          {onRetry && (
            <Button size={32} icon="refresh" onClick={onRetry}>
              {t("button.retry")}
            </Button>
          )}
          {helpHref && (
            <TextLink href={helpHref} icon="help">
              {t("error.help")}
            </TextLink>
          )}
        </Row>
      )}
      {(raw || id) && (
        <details className="border-t border-t-line pt-10">
          <summary className="cursor-pointer text-13 text-meta">
            {t("error.support_details")}
          </summary>
          <div className="mt-8">
            <Pre>
              {[raw, id && t("error.support_id", { id })]
                .filter(Boolean)
                .join("\n")}
            </Pre>
          </div>
        </details>
      )}
    </Stack>
  );

  if (title === undefined) return content;

  return (
    <Pane title={title} tone="down" pad={18} gap={12} className={className}>
      {content}
    </Pane>
  );
}
