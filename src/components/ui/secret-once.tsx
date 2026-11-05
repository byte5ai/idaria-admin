"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";

import { cn } from "@/lib/cn";

import { Button } from "./button";
import { CopyResult, type CopyState, useCopy } from "./copy-value";
import { Row, Stack } from "./layout";

export type SecretOnceProps = {
  /** The secret. Show it once, never keep it beyond confirmation. */
  value: string;
  /** Why it is only shown now. */
  message: ReactNode;
  /** „Ich habe ihn kopiert“. Says the noun of the secret. */
  confirmLabel: ReactNode;
  /** The owner drops the secret here. */
  onConfirm: () => void;
  /** What stays blocked until then. */
  blockedHint?: ReactNode;
  /** Initial copy result, for static rendering. */
  defaultCopied?: boolean;
  /** Tighter form with the value in 14 px and a small confirm button. */
  compact?: boolean;
};

/** One-time secret. Put it into a `Pane` with `tone="ok"`. */
export function SecretOnce({
  value,
  message,
  confirmLabel,
  onConfirm,
  blockedHint,
  defaultCopied,
  compact,
}: SecretOnceProps) {
  const t = useTranslations("global");
  const { state, copy } = useCopy(value, 0);
  const [initial] = useState<CopyState>(defaultCopied ? "copied" : "idle");
  const result = state === "idle" ? initial : state;

  return (
    <Stack>
      <p className="m-0 text-14 leading-[1.5] text-text">{message}</p>
      <div className="flex items-center gap-8 rounded-control border border-line-strong bg-web-card px-12 py-10">
        <code
          className={cn(
            "min-w-0 flex-1 font-mono wrap-anywhere text-(--light-neutral)",
            compact ? "text-14" : "text-13",
          )}
        >
          {value}
        </code>
        <Button size={32} icon="copy" onClick={() => void copy()}>
          {t("button.copy")}
        </Button>
      </div>
      <CopyResult state={result} />
      <Row>
        <Button variant="primary" size={compact ? 32 : 40} onClick={onConfirm}>
          {confirmLabel}
        </Button>
        {blockedHint && (
          <span className="text-13 leading-[1.45] text-meta">
            {blockedHint}
          </span>
        )}
      </Row>
    </Stack>
  );
}
