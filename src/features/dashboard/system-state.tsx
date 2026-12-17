"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";

import {
  Pane,
  Skeleton,
  Status,
  type StatusTone,
  TextLink,
} from "@/components/ui";
import { cn } from "@/lib/cn";

const GRID =
  "grid grid-cols-[minmax(140px,1.1fr)_minmax(130px,1fr)_minmax(0,2.4fr)_auto] items-center gap-16 border-b border-b-line px-20 py-12";

export type HealthRow = {
  id: string;
  title: string;
  tone: Extract<StatusTone, "ok" | "warn" | "down" | "neutral">;
  status: string;
  detail: string;
  href: string;
  loading?: boolean;
  /** Sentence for the page headline when this row leads. */
  headline?: string;
};

function SystemRow({ row }: { row: HealthRow }) {
  const t = useTranslations("dashboard");
  const attention = row.tone === "warn" || row.tone === "down";
  return (
    <div className={GRID}>
      <span
        className={cn(
          "text-14 font-medium",
          attention ? "text-ink" : "text-text",
        )}
      >
        {row.title}
      </span>
      {row.loading ? (
        <Skeleton width={90} />
      ) : (
        <Status tone={row.tone} className="whitespace-normal!">
          {row.status}
        </Status>
      )}
      {row.loading ? (
        <Skeleton width="70%" />
      ) : (
        <span
          className={cn(
            "text-13 leading-[1.45]",
            attention ? "text-text" : "text-meta",
          )}
        >
          {row.detail}
        </span>
      )}
      <TextLink href={row.href} icon="arrow-right">
        {t("button.manage")}
      </TextLink>
    </div>
  );
}

export function SystemState({
  rows,
  actions,
}: {
  rows: readonly HealthRow[];
  actions?: ReactNode;
}) {
  const t = useTranslations("dashboard");
  const [all, setAll] = useState(false);
  // Running areas need nobody; loading ones hold their place.
  const calm = all
    ? []
    : rows.filter((row) => row.tone === "ok" && !row.loading);
  const shown = rows.filter((row) => !calm.includes(row));
  return (
    <Pane flush title={t("title.system_state")} actions={actions}>
      {shown.map((row) => (
        <SystemRow key={row.id} row={row} />
      ))}
      {calm.length > 0 && (
        <div className="px-20 py-14">
          <TextLink onClick={() => setAll(true)}>
            {t("button.show_calm", { count: calm.length })}
          </TextLink>
        </div>
      )}
    </Pane>
  );
}
