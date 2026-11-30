"use client";

import { ErrorBlock } from "@/components/ui";
import { ApiError } from "@/lib/core/api";

/**
 * Error block whose sentence is chosen by the server's error code. `codes`
 * maps a code to an already translated sentence; an unknown code falls back
 * to the generic text the block resolves itself.
 */
export function CodedError({
  error,
  codes,
  title,
  onRetry,
}: {
  error: unknown;
  codes: Readonly<Record<string, string>>;
  title?: string;
  onRetry?: () => void;
}) {
  const code = error instanceof ApiError ? error.code : null;
  const what = code ? codes[code] : undefined;
  return (
    <ErrorBlock
      error={error}
      {...(title ? { title } : {})}
      {...(what ? { what } : {})}
      {...(onRetry ? { onRetry } : {})}
    />
  );
}
