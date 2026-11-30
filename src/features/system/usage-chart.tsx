"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Table, TableScroll, Td, Th } from "@/components/ui";
import { cn } from "@/lib/cn";

import type { UsageBucket, UsageBucketSize } from "./api";
import { useUsageFormat } from "./usage-table";

const CHART_HEIGHT = 200;
const TICKS = 3;

/** A round step that gives about three grid lines. */
function niceStep(max: number): number {
  const rough = max / TICKS;
  const power = 10 ** Math.floor(Math.log10(rough));
  const fraction = rough / power;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return nice * power;
}

type BucketLabel = (value: string, weekday: boolean) => string;

function Tooltip({
  bucket,
  label,
}: {
  bucket: UsageBucket;
  label: BucketLabel;
}) {
  const t = useTranslations("system_usage");
  const { money } = useUsageFormat();
  return (
    <div
      role="tooltip"
      className="absolute bottom-182 left-[50%] z-2 flex [transform:translateX(-50%)] flex-col gap-2 rounded-menu border border-line-strong bg-lit px-10 py-8 whitespace-nowrap shadow-lit"
    >
      <span className="text-12 text-meta">{label(bucket.bucket, false)}</span>
      <span className="text-14 text-ink tabular-nums">
        {t("chart.tooltip", {
          cost: money(bucket.costUsd),
          calls: bucket.calls,
        })}
      </span>
    </div>
  );
}

export function CostChart({
  series,
  size,
  weekdays,
  label,
}: {
  series: readonly UsageBucket[];
  size: UsageBucketSize;
  weekdays: boolean;
  label: BucketLabel;
}) {
  const t = useTranslations("system_usage");
  const { money, tick: tickLabel } = useUsageFormat();
  const [hovered, setHovered] = useState<string | null>(null);

  const max = Math.max(...series.map((bucket) => bucket.costUsd), 0);
  const step = max > 0 ? niceStep(max) : 1;
  const top = Math.max(step, Math.ceil(max / step) * step);
  const ticks = Array.from(
    { length: Math.floor(top / step) },
    (_, index) => (index + 1) * step,
  );
  const highest = series.reduce<UsageBucket | undefined>(
    (best, bucket) => (!best || bucket.costUsd > best.costUsd ? bucket : best),
    undefined,
  );
  const first = series[0];
  const last = series[series.length - 1];

  return (
    <div
      role="img"
      aria-label={t(size === "hour" ? "chart.aria_hour" : "chart.aria_day", {
        count: series.length,
        peak: highest ? label(highest.bucket, false) : "",
        cost: highest ? money(highest.costUsd) : "",
      })}
      className="relative pt-8 pr-0 pb-0 pl-36"
      onMouseLeave={() => setHovered(null)}
    >
      {ticks.map((tick) => (
        <div
          key={tick}
          className="absolute right-0 left-0 border-t border-t-line"
          style={{ bottom: 28 + (tick / top) * CHART_HEIGHT }}
        >
          <span className="absolute -top-16 left-0 text-11 text-meta">
            {tickLabel(tick)}
          </span>
        </div>
      ))}
      <div className="relative flex items-end gap-2">
        {series.map((bucket) => {
          const active = hovered === bucket.bucket;
          const height =
            bucket.costUsd > 0
              ? Math.max(2, (bucket.costUsd / top) * CHART_HEIGHT)
              : 0;
          return (
            <div
              key={bucket.bucket}
              className="flex min-w-0 flex-1 flex-col items-center gap-8"
              onMouseEnter={() => setHovered(bucket.bucket)}
            >
              <div className="relative flex h-200 w-full items-end justify-center">
                {active && <Tooltip bucket={bucket} label={label} />}
                <div
                  className={cn(
                    "box-content w-[60%] max-w-56 rounded-t-[4px]",
                    active ? "bg-primary" : "bg-text",
                  )}
                  style={{ height }}
                />
              </div>
              <span
                className={cn(
                  "overflow-hidden text-12 whitespace-nowrap text-meta",
                  !weekdays && "h-20",
                )}
              >
                {weekdays ? label(bucket.bucket, true) : " "}
              </span>
            </div>
          );
        })}
      </div>
      {!weekdays && first && last && (
        <div className="-mt-20 flex justify-between gap-16 text-12 text-meta">
          <span>{label(first.bucket, false)}</span>
          {last !== first && <span>{label(last.bucket, false)}</span>}
        </div>
      )}
    </div>
  );
}

export function CostTable({
  series,
  label,
}: {
  series: readonly UsageBucket[];
  label: BucketLabel;
}) {
  const t = useTranslations("system_usage");
  const { money, count } = useUsageFormat();
  return (
    <TableScroll vertical className="max-h-320">
      <Table stickyHead>
        <thead>
          <tr>
            <Th>{t("chart.column_date")}</Th>
            <Th>{t("chart.column_cost")}</Th>
            <Th>{t("chart.column_calls")}</Th>
          </tr>
        </thead>
        <tbody>
          {series.map((bucket) => (
            <tr key={bucket.bucket}>
              <Td strong>{label(bucket.bucket, false)}</Td>
              <Td>{money(bucket.costUsd)}</Td>
              <Td>{count(bucket.calls)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </TableScroll>
  );
}
