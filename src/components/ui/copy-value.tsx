"use client";

import { useTranslations } from "next-intl";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { Button, type ButtonSize } from "./button";
import { Code } from "./code";
import { IconButton } from "./icon-button";
import { Status } from "./status";

export type CopyState = "idle" | "copied" | "failed";

/** Copies to the clipboard. `copied` falls back to idle after `resetMs`. */
export function useCopy(value: string, resetMs = 2000) {
  const [state, setState] = useState<CopyState>("idle");
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = useCallback(async () => {
    window.clearTimeout(timer.current);
    const next = await navigator.clipboard
      .writeText(value)
      .then((): CopyState => "copied")
      .catch((): CopyState => "failed");
    setState(next);
    if (resetMs > 0) {
      timer.current = window.setTimeout(() => setState("idle"), resetMs);
    }
    return next;
  }, [value, resetMs]);

  return { state, copy };
}

export type CopyButtonProps = {
  value: string;
  size?: ButtonSize;
  /** Overrides „Kopieren“. */
  label?: ReactNode;
  onCopied?: () => void;
};

/** Button with text, for secrets and device codes. Confirms in place. */
export function CopyButton({
  value,
  size = 32,
  label,
  onCopied,
}: CopyButtonProps) {
  const t = useTranslations("global");
  const { state, copy } = useCopy(value);
  const copied = state === "copied";
  return (
    <Button
      size={size}
      icon={copied ? "check" : "copy"}
      onClick={async () => {
        if ((await copy()) === "copied") onCopied?.();
      }}
    >
      {copied ? t("status.copied") : (label ?? t("button.copy"))}
    </Button>
  );
}

/** „kopiert“ or the hint to copy by hand. */
export function CopyResult({ state }: { state: CopyState }) {
  const t = useTranslations("global");
  if (state === "idle") return null;
  return state === "copied" ? (
    <Status tone="ok">{t("status.copied")}</Status>
  ) : (
    <Status tone="warn">{t("status.copy_failed")}</Status>
  );
}

export type CopyValueProps = {
  value: string;
  /** Accessible name of the copy button, for example „Key-ID kopieren“. */
  label: string;
  /** Shortened display. The full value is what gets copied. */
  display?: ReactNode;
};

/** Mono value with a small copy button, for table cells and detail rows. */
export function CopyValue({ value, label, display }: CopyValueProps) {
  const t = useTranslations("global");
  const { state, copy } = useCopy(value);
  const copied = state === "copied";
  return (
    <div className="flex min-w-0 items-center justify-start gap-4">
      <Code>{display ?? value}</Code>
      <IconButton
        icon={copied ? "check" : "copy"}
        size={26}
        label={copied ? t("status.copied") : label}
        onClick={() => void copy()}
      />
    </div>
  );
}
