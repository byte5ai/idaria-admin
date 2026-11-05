"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { TextLink } from "./text-link";

export type ValueSource = "default" | "store" | "override";

export type InheritedValueProps = {
  source: ValueSource;
  /** Overrides the word for the source, for example „erbt Installation“. */
  label?: ReactNode;
  /** With `source="override"`: back to the inherited value, not emptying. */
  onReset?: () => void;
  /** Overrides „auf Store-Wert“. */
  resetLabel?: ReactNode;
};

/** Where a value comes from. Goes into `Field`'s `aside`. */
export function InheritedValue({
  source,
  label,
  onReset,
  resetLabel,
}: InheritedValueProps) {
  const t = useTranslations("global");

  if (source !== "override") {
    return (
      <span className="text-12 text-meta">
        {label ?? t(`inherited.${source}`)}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-10">
      <span className="text-12 font-medium text-ink">
        {label ?? t("inherited.override")}
      </span>
      {onReset && (
        <TextLink icon="undo" onClick={onReset}>
          {resetLabel ?? t("inherited.reset")}
        </TextLink>
      )}
    </span>
  );
}
