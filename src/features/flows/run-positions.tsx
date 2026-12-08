"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import {
  Button,
  Fact,
  FactGrid,
  Hint,
  Segmented,
  Stack,
  Status,
  type StatusTone,
  Table,
  TableScroll,
  Td,
  Th,
  Tr,
} from "@/components/ui";

import { MessageOutcomeStatus } from "./run-messages";
import type { ItemStatus, RunItem, RunMessage } from "./run-model";
import { useWhen } from "./when";

export const ITEM_TONE: Record<ItemStatus, StatusTone> = {
  open: "neutral",
  reminded: "warn",
  second_reminder: "warn",
  escalated: "down",
  resolved: "ok",
  unreachable: "warn",
  no_receipt: "rest",
};

type Filter = "all" | "open" | "escalated" | "unreachable" | "done";

const FILTER: Record<Exclude<Filter, "all">, readonly ItemStatus[]> = {
  open: ["open", "reminded", "second_reminder"],
  escalated: ["escalated"],
  unreachable: ["unreachable"],
  done: ["resolved", "no_receipt"],
};

const matches = (filter: Filter, item: RunItem) =>
  filter === "all" ||
  (item.status !== null && FILTER[filter].includes(item.status));

/** „reminded“ → „erinnert“; an unknown status shows as it came. */
export function useItemStatusLabel() {
  const t = useTranslations("workflows");
  return (item: Pick<RunItem, "status" | "statusRaw">) =>
    item.status
      ? t(`positions.status.${item.status}`)
      : item.statusRaw.replace(/_/g, " ") || "–";
}

export function useReasonLabel() {
  const t = useTranslations("workflows");
  return (reason: string) => {
    const key = `positions.reason.${reason}`;
    return t.has(key) ? t(key) : reason.replace(/_/g, " ");
  };
}

function ItemStatusCell({ item }: { item: RunItem }) {
  const when = useWhen();
  const label = useItemStatusLabel();
  const reason = useReasonLabel();
  return (
    <span className="flex flex-col gap-2">
      <Status tone={item.status ? ITEM_TONE[item.status] : "rest"}>
        {label(item)}
        {item.statusAt ? ` · ${when(item.statusAt)}` : ""}
      </Status>
      {item.reason && (
        <span className="text-12 text-meta">{reason(item.reason)}</span>
      )}
    </span>
  );
}

function ItemDetail({
  item,
  messages,
  stepLabel,
}: {
  item: RunItem;
  messages: readonly RunMessage[];
  stepLabel: (stepId: string) => string;
}) {
  const t = useTranslations("workflows");
  const when = useWhen();
  const label = useItemStatusLabel();
  return (
    <div className="grid gap-24 min-[1100px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
      <Stack gap={8}>
        <span className="text-12 text-meta">{t("positions.history")}</span>
        {item.history.length === 0 ? (
          <Hint>{t("positions.history_empty")}</Hint>
        ) : (
          item.history.map((entry) => (
            <span
              key={`${entry.at}-${entry.status ?? ""}`}
              className="text-13 text-text"
            >
              <span className="text-meta tabular-nums">{when(entry.at)}</span>{" "}
              {entry.text ??
                (entry.status
                  ? label({ status: entry.status, statusRaw: entry.status })
                  : "–")}
            </span>
          ))
        )}
      </Stack>
      <Stack gap={8}>
        <span className="text-12 text-meta">{t("positions.messages")}</span>
        {messages.length === 0 ? (
          <Hint>{t("positions.messages_none")}</Hint>
        ) : (
          messages.map((message) => (
            <Stack
              key={`${message.stepId}-${message.at}-${message.to}`}
              gap={4}
            >
              <span className="flex flex-wrap items-center gap-8 text-13">
                <MessageOutcomeStatus message={message} />
                <span className="text-text">
                  {[
                    message.to,
                    t.has(`messages.channel.${message.channel}`)
                      ? t(`messages.channel.${message.channel}`)
                      : message.channel,
                    message.agent,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              {message.text && (
                <span className="text-13 whitespace-pre-line text-meta">
                  {message.text}
                </span>
              )}
            </Stack>
          ))
        )}
      </Stack>
      <Stack gap={8}>
        <FactGrid columns={2}>
          {item.fields.map((field) => (
            <Fact key={field.key} label={field.label}>
              <span className={field.kind === "text" ? "" : "tabular-nums"}>
                {field.value || "–"}
              </span>
            </Fact>
          ))}
          <Fact label={t("positions.reported_by")}>
            {stepLabel(item.stepId)}
          </Fact>
          <Fact label={t("positions.id")}>
            <code className="font-mono text-13">{item.id}</code>
          </Fact>
        </FactGrid>
        {item.link && (
          <span>
            <Button
              size={32}
              iconRight="external"
              href={item.link.url}
              external
            >
              {item.link.label}
            </Button>
          </span>
        )}
      </Stack>
    </div>
  );
}

/** One row per item of the run, its status, and on demand its story. */
export function RunPositions({
  items,
  messages,
  stepLabel,
  personalDataRemoved,
  complete,
}: {
  items: readonly RunItem[];
  messages: readonly RunMessage[];
  stepLabel: (stepId: string) => string;
  personalDataRemoved: boolean;
  /** All pages loaded: only then are the filter counts the run's counts. */
  complete: boolean;
}) {
  const t = useTranslations("workflows");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);
  const counts = useMemo(
    () =>
      Object.fromEntries(
        (["all", "open", "escalated", "unreachable", "done"] as const).map(
          (key) => [key, items.filter((item) => matches(key, item)).length],
        ),
      ) as Record<Filter, number>,
    [items],
  );
  const byItem = useMemo(() => {
    const map = new Map<string, RunMessage[]>();
    for (const message of messages) {
      for (const id of message.itemIds) {
        map.set(id, [...(map.get(id) ?? []), message]);
      }
    }
    return map;
  }, [messages]);

  if (items.length === 0) return <Hint>{t("positions.empty")}</Hint>;
  const shown = items.filter((item) => matches(filter, item));

  return (
    <Stack gap={12}>
      <Segmented<Filter>
        aria-label={t("positions.filter")}
        value={filter}
        onChange={setFilter}
        options={(Object.keys(counts) as Filter[]).map((key) => ({
          value: key,
          label: complete
            ? `${t(`positions.filter_${key}`)} ${counts[key]}`
            : t(`positions.filter_${key}`),
        }))}
      />
      {personalDataRemoved && <Hint>{t("positions.personal_removed")}</Hint>}
      {!complete && (
        <Hint>{t("positions.partial", { count: items.length })}</Hint>
      )}
      <TableScroll>
        <Table rowHeight={52}>
          <thead>
            <tr>
              <Th>{t("positions.col_person")}</Th>
              <Th>{t("positions.col_subject")}</Th>
              <Th>{t("positions.col_status")}</Th>
              <Th>{t("positions.col_step")}</Th>
            </tr>
          </thead>
          <tbody>
            {shown.map((item) => (
              <Tr
                key={item.id}
                selected={open === item.id}
                onClick={() => setOpen(open === item.id ? null : item.id)}
                detail={
                  open === item.id ? (
                    <ItemDetail
                      item={item}
                      messages={byItem.get(item.id) ?? []}
                      stepLabel={stepLabel}
                    />
                  ) : null
                }
              >
                <Td strong>{item.person?.name ?? "–"}</Td>
                <Td>{item.subject || "–"}</Td>
                <Td>
                  <ItemStatusCell item={item} />
                </Td>
                <Td>{stepLabel(item.stepId)}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </TableScroll>
    </Stack>
  );
}
