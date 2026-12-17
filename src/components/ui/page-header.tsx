"use client";

import { size } from "lodash";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Fragment, type ReactNode, useRef } from "react";

import { cn } from "@/lib/cn";

import { Skeleton } from "./skeleton";
import { useConeLight } from "./use-cone-light";

export type BreadcrumbItem = { label: ReactNode; href?: string };

export function Breadcrumbs({ items }: { items: readonly BreadcrumbItem[] }) {
  const t = useTranslations("global");
  const lastIndex = size(items) - 1;
  return (
    <nav
      aria-label={t("breadcrumb.label")}
      className="flex flex-wrap items-center gap-8"
    >
      {items.map((item, index) => (
        <Fragment key={index}>
          {index > 0 && <span className="text-dim">/</span>}
          {index === lastIndex ? (
            // The page you are on is not a link to itself.
            <span aria-current="page" className="text-13 text-meta">
              {item.label}
            </span>
          ) : item.href ? (
            <Link
              href={item.href}
              className="text-13 text-meta no-underline transition-colors duration-150 ease-light hover:text-ink hover:opacity-100"
            >
              {item.label}
            </Link>
          ) : (
            <span className="text-13 text-meta">{item.label}</span>
          )}
        </Fragment>
      ))}
    </nav>
  );
}

export type PageHeaderProps = {
  title: ReactNode;
  /** Line above the title in display headers. */
  eyebrow?: ReactNode;
  breadcrumbs?: readonly BreadcrumbItem[];
  /** The situation line: context in `meta`, what needs a decision in `ink`. */
  /** `pending` holds the line's place while its data loads. */
  situation?: { context: ReactNode; attention?: ReactNode } | "pending";
  description?: ReactNode;
  actions?: ReactNode;
  /** Short facts in a row below the title, 18 apart. */
  meta?: ReactNode;
  /** 34 for screens, 44 for display pages. */
  size?: 34 | 44;
};

export function PageHeader({
  title,
  eyebrow,
  breadcrumbs,
  situation,
  description,
  actions,
  meta,
  size = 34,
}: PageHeaderProps) {
  const display = size === 44;
  const heading = useRef<HTMLHeadingElement>(null);
  useConeLight(heading);
  return (
    <header className={cn("flex flex-col", display ? "gap-10" : "gap-12 pb-8")}>
      {breadcrumbs && <Breadcrumbs items={breadcrumbs} />}
      {eyebrow && <p className="m-0 text-15 text-meta">{eyebrow}</p>}
      <div className="flex flex-wrap items-end justify-between gap-16">
        <div className="flex min-w-0 flex-col gap-10">
          <h1
            ref={heading}
            className={cn(
              "m-0 leading-[1.2] font-light tracking-[-0.5px] text-ink",
              display ? "text-44" : "text-34",
            )}
          >
            {title}
          </h1>
          {situation === "pending" && (
            <div className="flex h-[1.3em] items-center text-22">
              <Skeleton height={20} width={320} className="max-w-full" />
            </div>
          )}
          {situation && situation !== "pending" && (
            <p className="m-0 max-w-[46ch] text-22 leading-[1.3] font-light tracking-[-0.3px] text-ink">
              <span className="text-meta">{situation.context}</span>
              {situation.attention && <> {situation.attention}</>}
            </p>
          )}
          {description && (
            <p
              className={cn(
                "m-0 leading-[1.5]",
                display
                  ? "text-15 text-text"
                  : "max-w-[72ch] text-14 text-meta",
              )}
            >
              {description}
            </p>
          )}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-8">{actions}</div>
        )}
      </div>
      {meta && <div className="flex flex-wrap items-center gap-18">{meta}</div>}
    </header>
  );
}

/** Heading between panes. */
export function SectionHeader({
  title,
  description,
}: {
  title: ReactNode;
  description?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-6">
      <h2 className="m-0 text-20 leading-[1.3] font-medium tracking-[-0.2px] text-ink">
        {title}
      </h2>
      {description && (
        <p className="m-0 max-w-[70ch] text-14 leading-[1.5] text-text">
          {description}
        </p>
      )}
    </div>
  );
}
