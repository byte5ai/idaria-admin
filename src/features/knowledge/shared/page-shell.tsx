"use client";

import { useTranslations } from "next-intl";
import type { ComponentProps, ReactNode } from "react";

import { Page, PageHeader } from "@/components/ui";

/** Breadcrumb roots of every Wissen screen. */
export function useKnowledgeCrumbs() {
  const t = useTranslations("knowledge");
  return {
    root: { label: t("area.title"), href: "/knowledge/memories" },
  };
}

export function KnowledgePage({
  children,
  ...header
}: ComponentProps<typeof PageHeader> & { children: ReactNode }) {
  return (
    <Page>
      <PageHeader {...header} />
      {children}
    </Page>
  );
}
