"use client";

import { useFormatter, useTranslations } from "next-intl";
import { createContext, useContext, useMemo } from "react";

import {
  Code,
  Hint,
  Pane,
  Status,
  Table,
  TableScroll,
  Td,
  Th,
} from "@/components/ui";

import type { UsageByKey } from "./api";

/** Sub-cent calls would round to nothing with two decimals. */
function digits(value: number): number {
  return value > 0 && value < 1 ? 4 : 2;
}

/** EUR per USD while the EUR view is on; `null` keeps the ledger's USD. */
export const EurPerUsdContext = createContext<number | null>(null);

/** Ledger amounts are USD; the EUR view converts at the ECB rate. */
export function useUsageFormat(override?: number | null) {
  const format = useFormatter();
  const fromContext = useContext(EurPerUsdContext);
  const eurPerUsd = override === undefined ? fromContext : override;
  return useMemo(() => {
    const currency = eurPerUsd === null ? "USD" : "EUR";
    const rate = eurPerUsd ?? 1;
    return {
      /** A ledger amount in the display currency. */
      money: (value: number) => {
        const converted = value * rate;
        return format.number(converted, {
          style: "currency",
          currency,
          minimumFractionDigits: digits(Math.abs(converted)),
          maximumFractionDigits: digits(Math.abs(converted)),
        });
      },
      /** The ledger amount itself, always USD. */
      usd: (value: number) =>
        format.number(value, {
          style: "currency",
          currency: "USD",
          minimumFractionDigits: digits(value),
          maximumFractionDigits: digits(value),
        }),
      /** Chart axis: whole units read better than `20,00 $`. */
      tick: (value: number) =>
        format.number(value * rate, {
          style: "currency",
          currency,
          maximumFractionDigits: value * rate >= 1 ? 0 : 2,
        }),
      count: (value: number) => format.number(value),
      tokens: (value: number) =>
        value >= 1_000_000
          ? `${format.number(value / 1_000_000, {
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            })} M`
          : value >= 1_000
            ? `${format.number(value / 1_000, {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              })} k`
            : format.number(value),
      percent: (ratio: number) =>
        format.number(ratio, { style: "percent", maximumFractionDigits: 0 }),
    };
  }, [format, eurPerUsd]);
}

function ShareBar({ share, label }: { share: number; label: string }) {
  return (
    <div className="flex items-center gap-8">
      <div className="box-content h-4 w-80 rounded-editor bg-line">
        <div
          className="box-content h-4 rounded-editor bg-primary"
          style={{ width: `${Math.min(100, share * 100)}%` }}
        />
      </div>
      <span className="text-12 text-meta">{label}</span>
    </div>
  );
}

function rowName(row: UsageByKey, t: ReturnType<typeof useTranslations>) {
  if (row.group === "builder") {
    return t("group.builder", { count: row.members ?? 1 });
  }
  if (row.group === "other") {
    return t("group.other", { count: row.members ?? 1 });
  }
  return row.key;
}

export function BreakdownPane({
  title,
  column,
  rows,
  total,
  mono,
}: {
  title: string;
  column: string;
  rows: readonly UsageByKey[];
  total: number;
  mono?: boolean;
}) {
  const t = useTranslations("system_usage");
  const { money, tokens, count, percent } = useUsageFormat();
  const showReference = rows.some((row) => row.referenceCostUsd > 0);

  return (
    <Pane flush title={title}>
      {rows.length === 0 ? (
        <div className="p-16">
          <Hint>{t("chart.empty")}</Hint>
        </div>
      ) : (
        <TableScroll>
          <Table>
            <thead>
              <tr>
                <Th>{column}</Th>
                <Th>{t("breakdown.cost")}</Th>
                <Th>{t("breakdown.share")}</Th>
                <Th>{t("breakdown.calls")}</Th>
                <Th>{t("breakdown.input")}</Th>
                <Th>{t("breakdown.output")}</Th>
                <Th title={t("breakdown.cache_hint")}>
                  {t("breakdown.cache")}
                </Th>
                {showReference && <Th>{t("breakdown.reference")}</Th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const unpriced = row.unpricedCalls ?? 0;
                const noPrice = unpriced > 0 && unpriced >= row.calls;
                const share = total > 0 ? row.costUsd / total : 0;
                const name = rowName(row, t);
                return (
                  <tr key={`${row.group ?? "key"}:${row.key}`}>
                    <Td strong>
                      {mono && !row.group ? <Code>{name}</Code> : name}
                    </Td>
                    <Td>
                      {noPrice ? (
                        <span className="text-meta">—</span>
                      ) : (
                        money(row.costUsd)
                      )}
                    </Td>
                    <Td>
                      {noPrice ? (
                        <Status tone="warn">{t("breakdown.no_price")}</Status>
                      ) : (
                        <>
                          <ShareBar share={share} label={percent(share)} />
                          {unpriced > 0 && (
                            <Hint>
                              {t("breakdown.partly_unpriced", {
                                count: unpriced,
                              })}
                            </Hint>
                          )}
                        </>
                      )}
                    </Td>
                    <Td>{count(row.calls)}</Td>
                    <Td>{tokens(row.inputTokens)}</Td>
                    <Td>{tokens(row.outputTokens)}</Td>
                    <Td>
                      {row.cacheReadTokens + row.cacheCreationTokens > 0
                        ? `${tokens(row.cacheReadTokens)} / ${tokens(row.cacheCreationTokens)}`
                        : "–"}
                      {(row.cacheSavingsUsd ?? 0) !== 0 && (
                        <Hint>
                          {t("breakdown.cache_savings", {
                            saving: money(row.cacheSavingsUsd ?? 0),
                          })}
                        </Hint>
                      )}
                    </Td>
                    {showReference && (
                      <Td>
                        {row.referenceCostUsd > 0
                          ? money(row.referenceCostUsd)
                          : "–"}
                      </Td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </TableScroll>
      )}
    </Pane>
  );
}
