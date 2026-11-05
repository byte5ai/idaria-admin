"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Button } from "./button";

export type LoadMoreProps = {
  onClick: () => void;
  loading?: boolean;
  /** Overrides „Mehr laden“. */
  label?: ReactNode;
};

/** The boards page with „Mehr laden“ below a list, not with page numbers. */
export function LoadMore({ onClick, loading, label }: LoadMoreProps) {
  const t = useTranslations("global");
  return (
    <div>
      <Button variant="ghost" loading={loading} onClick={onClick}>
        {label ?? t("button.load_more")}
      </Button>
    </div>
  );
}
