"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ConfirmAction,
  ErrorBlock,
  Hint,
  Modal,
  Pane,
  Row,
  Skeleton,
  Stack,
  Status,
  type StatusTone,
  Table,
  TableScroll,
  Td,
  TextLink,
  Th,
} from "@/components/ui";
import {
  type ConductorRunResult,
  type FacilitationOverview,
  getConductorRun,
  terminateFacilitation,
} from "@/lib/core/api";

import { RunStatus } from "./run-status";
import { RunTrace } from "./run-trace";
import { useWhen } from "./when";

type VerdictItem = NonNullable<
  NonNullable<NonNullable<FacilitationOverview["run"]>["lastVerdict"]>["items"]
>[number];

const ITEM_TONE: Record<string, StatusTone> = {
  done: "ok",
  partial: "warn",
  open: "rest",
};

/** Chat delivers the DoD as one flat „1. … 2. …“ sentence. */
function splitDod(text: string): string[] | null {
  const parts = text
    .split(/(?=(?:^|\s)\d{1,2}\.\s)/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length < 2) return null;
  return parts.map((part) => part.replace(/^\d{1,2}\.\s*/, ""));
}

function ItemStatus({ status }: { status: VerdictItem["status"] }) {
  const t = useTranslations("workflows");
  if (!status) return <Status tone="rest">–</Status>;
  return (
    <Status tone={ITEM_TONE[status] ?? "rest"} size={12}>
      {t(`facilitation.item_${status}`)}
    </Status>
  );
}

function DodList({ facilitation }: { facilitation: FacilitationOverview }) {
  const items = facilitation.run?.lastVerdict?.items;
  const dod = facilitation.run?.definitionOfDone ?? "";
  if (items && items.length > 0) {
    return (
      <ol className="m-0 flex list-decimal flex-col gap-6 pl-20 text-14 text-text">
        {items.map((item, index) => (
          <li key={item.point ?? index}>
            <span className={item.status === "open" ? undefined : "text-ink"}>
              {item.label ?? "–"}
            </span>{" "}
            · <ItemStatus status={item.status} />
          </li>
        ))}
      </ol>
    );
  }
  const split = dod ? splitDod(dod) : null;
  if (split) {
    return (
      <ol className="m-0 flex list-decimal flex-col gap-6 pl-20 text-14 text-text">
        {split.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ol>
    );
  }
  return dod ? <p className="m-0 text-14 text-text">{dod}</p> : null;
}

function Details({
  facilitation,
  onClose,
}: {
  facilitation: FacilitationOverview;
  onClose: () => void;
}) {
  const t = useTranslations("workflows");
  const when = useWhen();
  const [trace, setTrace] = useState<ConductorRunResult | null>(null);
  const [failure, setFailure] = useState<unknown>(undefined);
  const [loading, setLoading] = useState(false);
  const { run, slug } = facilitation;
  const verdict = run?.lastVerdict;

  const loadTrace = async () => {
    if (!run) return;
    setLoading(true);
    setFailure(undefined);
    await getConductorRun(slug, run.id)
      .then((result) => {
        setTrace(result);
        return result;
      })
      .catch((error: unknown) => setFailure(error));
    setLoading(false);
  };

  const humans = (facilitation.participants ?? []).filter((p) => !p.isBot);

  return (
    <Modal
      open
      onClose={onClose}
      width={640}
      title={run?.goal ?? facilitation.name}
      description={
        facilitation.conversation
          ? `${facilitation.conversation.channelType} · ${facilitation.conversation.conversationId}`
          : undefined
      }
      footer={<Button onClick={onClose}>{t("button.close")}</Button>}
    >
      <Stack gap={16}>
        {verdict && (
          <Stack gap={4}>
            <Status
              tone={
                verdict.dodMet === true
                  ? "ok"
                  : verdict.dodMet === false
                    ? "warn"
                    : "rest"
              }
            >
              {verdict.dodMet === true
                ? t("facilitation.dod_met")
                : verdict.dodMet === false
                  ? t("facilitation.dod_open")
                  : t("facilitation.dod_unknown")}
            </Status>
            {verdict.summary && <Hint>{verdict.summary}</Hint>}
          </Stack>
        )}
        {verdict?.items && verdict.items.length > 0 && (
          <TableScroll>
            <Table rowHeight={44}>
              <thead>
                <tr>
                  <Th>{t("facilitation.col_point")}</Th>
                  <Th>{t("facilitation.col_status")}</Th>
                  <Th>{t("facilitation.col_note")}</Th>
                </tr>
              </thead>
              <tbody>
                {verdict.items.map((item, index) => (
                  <tr key={item.point ?? index}>
                    <Td strong>{item.label ?? "–"}</Td>
                    <Td>
                      <ItemStatus status={item.status} />
                    </Td>
                    <Td>{item.note ?? ""}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </TableScroll>
        )}
        {run?.definitionOfDone && (
          <Stack gap={4}>
            <span className="text-13 font-medium text-meta">
              {t("facilitation.dod")}
            </span>
            <p className="m-0 text-14 leading-[1.5] text-text">
              {run.definitionOfDone}
            </p>
          </Stack>
        )}
        <Hint>
          {[
            run ? t("facilitation.round", { rounds: run.rounds }) : null,
            facilitation.initiators.length > 0
              ? t("facilitation.initiators", {
                  names: facilitation.initiators.join(", "),
                })
              : null,
            facilitation.roleKey
              ? t("facilitation.role", { role: facilitation.roleKey })
              : null,
            facilitation.expiresAt
              ? t("facilitation.expires", {
                  when: when(facilitation.expiresAt),
                })
              : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Hint>
        {humans.length > 0 && (
          <Hint>
            {t("facilitation.participants", {
              names: humans.map((p) => p.displayName).join(", "),
            })}
            {facilitation.participantsPartial
              ? ` · ${t("facilitation.participants_partial")}`
              : ""}
          </Hint>
        )}
        {failure !== undefined && <ErrorBlock error={failure} />}
        {trace ? (
          <RunTrace result={trace} />
        ) : run ? (
          loading ? (
            <Skeleton height={80} />
          ) : (
            <TextLink icon="chevron-right" onClick={() => void loadTrace()}>
              {t("facilitation.trace")}
            </TextLink>
          )
        ) : (
          <Hint>{t("facilitation.no_run")}</Hint>
        )}
      </Stack>
    </Modal>
  );
}

function Facilitation({
  facilitation,
  onChanged,
}: {
  facilitation: FacilitationOverview;
  onChanged: () => void;
}) {
  const t = useTranslations("workflows");
  const [details, setDetails] = useState(false);
  const { run, conversation } = facilitation;
  return (
    <Stack>
      <Row gap={12}>
        {run && <RunStatus status={run.status} />}
        <Hint>
          {[
            conversation
              ? `${conversation.channelType} · ${conversation.conversationId}`
              : null,
            facilitation.createdByAgent
              ? t("facilitation.created_by", {
                  agent: facilitation.createdByAgent,
                })
              : null,
            run ? t("facilitation.round", { rounds: run.rounds }) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Hint>
      </Row>
      <span className="text-14 font-medium text-ink">
        {run?.goal ?? facilitation.name}
      </span>
      {run?.cancelRequestedAt && <Hint>{t("run.cancel_pending")}</Hint>}
      {facilitation.incomplete && (
        <Status tone="warn">{t("facilitation.incomplete")}</Status>
      )}
      <DodList facilitation={facilitation} />
      <Row gap={8}>
        <Button size={32} variant="ghost" onClick={() => setDetails(true)}>
          {t("facilitation.details")}
        </Button>
        <ConfirmAction
          level={1}
          tone="down"
          title={t("facilitation.stop_title")}
          confirmLabel={t("facilitation.stop")}
          onConfirm={async () => {
            await terminateFacilitation(facilitation.workflowId).then(
              onChanged,
            );
          }}
          trigger={({ start, busy }) => (
            <Button size={32} variant="danger" loading={busy} onClick={start}>
              {t("facilitation.stop")}
            </Button>
          )}
        >
          {t("facilitation.stop_body")}
        </ConfirmAction>
      </Row>
      {details && (
        <Details
          facilitation={facilitation}
          onClose={() => setDetails(false)}
        />
      )}
    </Stack>
  );
}

/** Live, agent-made moderation runs, so nobody moderates a meeting twice. */
export function FacilitationPane({
  facilitations,
  onChanged,
  onRefresh,
}: {
  facilitations: readonly FacilitationOverview[];
  onChanged: () => void;
  onRefresh?: () => void;
}) {
  const t = useTranslations("workflows");
  return (
    <Pane
      title={t("facilitation.title")}
      pad={16}
      gap={12}
      description={t("facilitation.subtitle")}
      actions={
        onRefresh && (
          <Button size={32} variant="ghost" icon="refresh" onClick={onRefresh}>
            {t("button.refresh")}
          </Button>
        )
      }
    >
      <Stack gap={20}>
        {facilitations.map((facilitation) => (
          <Facilitation
            key={facilitation.workflowId}
            facilitation={facilitation}
            onChanged={onChanged}
          />
        ))}
      </Stack>
    </Pane>
  );
}
