"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Hint,
  Status,
  type StatusTone,
  Table,
  TableScroll,
  Td,
  Th,
  Tr,
} from "@/components/ui";

import type { MessageOutcome, RunMessage } from "./run-model";
import { useWhen } from "./when";

const OUTCOME_TONE: Record<MessageOutcome, StatusTone> = {
  delivered: "ok",
  would_deliver: "neutral",
  deferred: "warn",
  refused: "down",
  unreachable: "warn",
};

/** ADR 0420 outcome as status text, with its code where it has one. */
export function MessageOutcomeStatus({ message }: { message: RunMessage }) {
  const t = useTranslations("workflows");
  const when = useWhen();
  const outcome = message.outcome
    ? t(`messages.outcome.${message.outcome}`)
    : message.outcomeRaw.replace(/_/g, " ") || "–";
  const codeKey = `messages.code.${message.code}`;
  const code = message.code
    ? t.has(codeKey)
      ? t(codeKey)
      : message.code.replace(/_/g, " ")
    : null;
  return (
    <span className="flex flex-col gap-2">
      <Status tone={message.outcome ? OUTCOME_TONE[message.outcome] : "rest"}>
        {outcome}
      </Status>
      {(code || message.notBefore) && (
        <span className="text-12 text-meta">
          {[
            code,
            message.notBefore
              ? t("messages.not_before", { when: when(message.notBefore) })
              : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      )}
    </span>
  );
}

/** Who got (or would get) which message, when, and how it went. */
export function RunMessages({
  messages,
  stepLabel,
  personalDataRemoved,
}: {
  messages: readonly RunMessage[];
  stepLabel: (stepId: string) => string;
  personalDataRemoved: boolean;
}) {
  const t = useTranslations("workflows");
  const when = useWhen();
  const [open, setOpen] = useState<number | null>(null);
  if (messages.length === 0) return <Hint>{t("messages.empty")}</Hint>;
  return (
    <>
      {personalDataRemoved && <Hint>{t("positions.personal_removed")}</Hint>}
      <TableScroll>
        <Table rowHeight={52}>
          <thead>
            <tr>
              <Th>{t("messages.col_to")}</Th>
              <Th>{t("messages.col_channel")}</Th>
              <Th>{t("messages.col_at")}</Th>
              <Th>{t("messages.col_outcome")}</Th>
              <Th>{t("messages.col_items")}</Th>
            </tr>
          </thead>
          <tbody>
            {messages.map((message, index) => (
              <Tr
                key={`${message.stepId}-${message.at}-${index}`}
                selected={open === index}
                onClick={
                  message.text
                    ? () => setOpen(open === index ? null : index)
                    : undefined
                }
                detail={
                  open === index && message.text ? (
                    <span className="max-w-[72ch] text-14 whitespace-pre-line text-text">
                      {message.text}
                    </span>
                  ) : null
                }
              >
                <Td strong={message.to !== ""}>
                  {message.to || (
                    <span className="text-meta">
                      {t("messages.person_removed")}
                    </span>
                  )}
                </Td>
                <Td>
                  <span className="flex flex-col gap-2">
                    <span>
                      {t.has(`messages.channel.${message.channel}`)
                        ? t(`messages.channel.${message.channel}`)
                        : message.channel || "–"}
                    </span>
                    <span className="text-12 text-meta">
                      {[message.agent, stepLabel(message.stepId)]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                </Td>
                <Td>
                  <span className="tabular-nums">{when(message.at)}</span>
                </Td>
                <Td>
                  <MessageOutcomeStatus message={message} />
                </Td>
                <Td>
                  <span className="tabular-nums">
                    {message.itemIds.length || "–"}
                  </span>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </TableScroll>
    </>
  );
}
