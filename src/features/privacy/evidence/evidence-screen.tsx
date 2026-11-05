"use client";

import { useFormatter, useNow, useTranslations } from "next-intl";
import { type ComponentProps, type ReactNode, useMemo, useState } from "react";

import {
  Button,
  Code,
  EmptyState,
  ErrorBlock,
  Hint,
  LoadMore,
  Page,
  PageHeader,
  Pane,
  Row,
  Segmented,
  Select,
  Skeleton,
  Status,
  Table,
  TableScroll,
  TableSkeletonRows,
  Td,
  TextLink,
  Th,
  Tr,
} from "@/components/ui";
import {
  getReceipt,
  type ReceiptsPageDto,
  type TurnReceiptDto,
} from "@/lib/core/receipts";
import { useResource } from "@/lib/use-resource";

import { timeText } from "../date-time";
import { EVIDENCE_PATH } from "../paths";
import { rowProps } from "../row-props";
import { downloadSignedExport, listReceiptsPage, PAGE_SIZE } from "./api";
import { ChainPane, useChainCheck, verdictOf } from "./chain-pane";
import { ReceiptDetail } from "./receipt-detail";
import { receiptAttention, severityOf, shortTurnId } from "./receipt-text";

type Range = "24h" | "7d" | "30d" | "all";

const RANGE_DAYS: Record<Exclude<Range, "all">, number> = {
  "24h": 1,
  "7d": 7,
  "30d": 30,
};

function rangeFrom(range: Range): string | undefined {
  if (range === "all") return undefined;
  const ms = RANGE_DAYS[range] * 24 * 60 * 60 * 1000;
  return new Date(Date.now() - ms).toISOString();
}

function Header({
  situation,
}: {
  situation: ComponentProps<typeof PageHeader>["situation"];
}) {
  const t = useTranslations("privacy_evidence");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);

  const download = async () => {
    setBusy(true);
    setError(undefined);
    await downloadSignedExport().catch((cause: unknown) => setError(cause));
    setBusy(false);
  };

  return (
    <>
      <PageHeader
        title={t("page.title")}
        breadcrumbs={[
          { label: t("page.section") },
          { label: t("page.crumb"), href: EVIDENCE_PATH },
        ]}
        situation={situation}
        description={t("page.description")}
        actions={
          <Button
            icon="download"
            loading={busy}
            onClick={() => void download()}
          >
            {t("button.export")}
          </Button>
        }
      />
      {error != null && (
        <ErrorBlock what={t("chain.export_error")} error={error} />
      )}
    </>
  );
}

function ReceiptRow({
  item,
  selected,
  detail,
  onSelect,
}: {
  item: TurnReceiptDto;
  selected: boolean;
  detail: ReactNode;
  onSelect: () => void;
}) {
  const t = useTranslations("privacy_evidence");
  const format = useFormatter();
  const now = useNow();
  const severity = severityOf(item.receipt);
  const channelModel = [
    item.channel,
    item.model,
    item.fallbackUsed && t("table.fallback"),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Tr selected={selected} detail={detail} {...rowProps(onSelect)}>
      <Td strong>
        <Code>{shortTurnId(item.turnId)}</Code>
      </Td>
      <Td>
        <Code color="text">{timeText(item.createdAt, format, now)}</Code>
      </Td>
      <Td>{channelModel}</Td>
      <Td>{item.receipt.fieldsMasked}</Td>
      <Td>{item.receipt.datasetsInterned}</Td>
      <Td>
        <Status tone={severity.tone}>{t(`severity.${severity.key}`)}</Status>
      </Td>
    </Tr>
  );
}

function TurnView({ turnId }: { turnId: string }) {
  const t = useTranslations("privacy_evidence");
  const receipt = useResource(() => getReceipt(turnId), [turnId]);
  return (
    <>
      <div>
        <TextLink href={EVIDENCE_PATH}>{t("button.back_all")}</TextLink>
      </div>
      {receipt.loading && !receipt.data && <Skeleton height={220} />}
      {receipt.error != null && !receipt.data && (
        <ErrorBlock
          title={t("error.list")}
          error={receipt.error}
          onRetry={() => void receipt.reload()}
        />
      )}
      {receipt.data && <ReceiptDetail item={receipt.data} />}
      {receipt.data === null && (
        <EmptyState title={t("empty.turn_title")} message={t("empty.turn")} />
      )}
    </>
  );
}

function ListView({ recent }: { recent: ReceiptsPageDto | undefined }) {
  const t = useTranslations("privacy_evidence");
  const [range, setRange] = useState<Range>("7d");
  const [scope, setScope] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [more, setMore] = useState<{
    items: TurnReceiptDto[];
    nextCursor?: string;
  } | null>(null);
  const [moreBusy, setMoreBusy] = useState(false);
  const [moreError, setMoreError] = useState<unknown>(undefined);

  const first = useResource(
    () =>
      listReceiptsPage({
        ...(scope ? { scope } : {}),
        ...(range === "all" ? {} : { from: rangeFrom(range) }),
      }),
    [range, scope],
  );

  const items = useMemo(
    () => [...(first.data?.items ?? []), ...(more?.items ?? [])],
    [first.data, more],
  );
  const cursor = more ? more.nextCursor : first.data?.nextCursor;
  const scopes = useMemo(() => {
    const names = new Set<string>();
    for (const item of [...(recent?.items ?? []), ...items]) {
      if (item.sessionScope) names.add(item.sessionScope);
    }
    if (scope) names.add(scope);
    return [...names].sort();
  }, [recent, items, scope]);

  const resetPaging = () => {
    setMore(null);
    setMoreError(undefined);
    setSelected(null);
  };

  const loadMore = async () => {
    if (!cursor) return;
    setMoreBusy(true);
    setMoreError(undefined);
    await listReceiptsPage({
      cursor,
      limit: PAGE_SIZE,
      ...(scope ? { scope } : {}),
      ...(range === "all" ? {} : { from: rangeFrom(range) }),
    })
      .then((page) => {
        setMore((current) => ({
          items: [...(current?.items ?? []), ...page.items],
          ...(page.nextCursor ? { nextCursor: page.nextCursor } : {}),
        }));
        return page;
      })
      .catch((cause: unknown) => setMoreError(cause));
    setMoreBusy(false);
  };

  const filtered = range !== "all" || scope !== "";

  return (
    <>
      <Row gap={12}>
        <Segmented
          aria-label={t("filter.range")}
          value={range}
          onChange={(value) => {
            setRange(value);
            resetPaging();
          }}
          options={[
            { value: "24h", label: t("filter.range_24h") },
            { value: "7d", label: t("filter.range_7d") },
            { value: "30d", label: t("filter.range_30d") },
            { value: "all", label: t("filter.range_all") },
          ]}
        />
        <Select
          aria-label={t("filter.scope")}
          className="w-200"
          value={scope}
          onChange={(value) => {
            setScope(value);
            resetPaging();
          }}
          options={[
            { value: "", label: t("filter.all_scopes") },
            ...scopes.map((name) => ({
              value: name,
              label: name,
              mono: true,
            })),
          ]}
        />
        <Hint>
          {t.rich("filter.retention", {
            var: (chunks) => <Code color="meta">{chunks}</Code>,
          })}
        </Hint>
      </Row>

      {first.error != null && !first.data && !first.loading ? (
        <ErrorBlock
          title={t("error.list")}
          error={first.error}
          onRetry={() => void first.reload()}
        />
      ) : first.data && items.length === 0 ? (
        <EmptyState
          title={filtered ? undefined : t("empty.title")}
          message={filtered ? t("empty.filtered") : t("empty.message")}
        />
      ) : (
        <Pane flush>
          <TableScroll>
            <Table>
              <thead>
                <tr>
                  <Th>{t("table.turn")}</Th>
                  <Th>{t("table.time")}</Th>
                  <Th>{t("table.channel_model")}</Th>
                  <Th>{t("table.masked")}</Th>
                  <Th>{t("table.interned")}</Th>
                  <Th>{t("table.severity")}</Th>
                </tr>
              </thead>
              <tbody>
                {!first.data && <TableSkeletonRows rows={3} columns={6} />}
                {items.map((item) => (
                  <ReceiptRow
                    key={item.turnId}
                    item={item}
                    selected={item.turnId === selected}
                    detail={
                      item.turnId === selected ? (
                        <ReceiptDetail key={item.turnId} item={item} />
                      ) : undefined
                    }
                    onSelect={() =>
                      setSelected((value) =>
                        value === item.turnId ? null : item.turnId,
                      )
                    }
                  />
                ))}
              </tbody>
            </Table>
          </TableScroll>
        </Pane>
      )}

      {moreError != null && (
        <ErrorBlock
          what={t("error.more")}
          error={moreError}
          onRetry={() => void loadMore()}
        />
      )}
      {cursor && (
        <LoadMore loading={moreBusy} onClick={() => void loadMore()} />
      )}
    </>
  );
}

/** Only a finished check may name the chain. The verdict is never assumed. */
function useSituation(
  result: ReturnType<typeof useChainCheck>["result"],
  page: ReceiptsPageDto | undefined,
) {
  const t = useTranslations("privacy_evidence");
  if (!page) return undefined;
  const receipts = receiptAttention(page, t);
  const verdict = result && verdictOf(result);
  if (result && verdict === "broken") {
    return {
      context: t("situation.checked", { count: result.checkedEntries }),
      attention: t("situation.broken"),
    };
  }
  if (verdict === "unsigned") {
    return {
      context: t("situation.unsigned"),
      attention: receipts ?? t("situation.unsigned_note"),
    };
  }
  return {
    context: t(verdict ? "situation.verified" : "situation.not_checked"),
    attention: receipts,
  };
}

export function EvidenceScreen({ turnId }: { turnId: string | null }) {
  const check = useChainCheck();
  const recent = useResource(() => listReceiptsPage({ limit: 100 }));
  const situation = useSituation(check.result, recent.data);
  const degraded = recent.error != null || check.error != null;
  return (
    <Page>
      <Header situation={degraded ? undefined : situation} />
      <ChainPane check={check} />
      {turnId ? (
        <TurnView turnId={turnId} />
      ) : (
        <ListView recent={recent.data} />
      )}
    </Page>
  );
}
