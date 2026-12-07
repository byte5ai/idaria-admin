"use client";

import { useSearchParams } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import {
  Button,
  Code,
  ConfirmAction,
  EmptyState,
  ErrorBlock,
  InlineNotice,
  Pane,
  Row,
  Status,
  type StatusTone,
  Table,
  TableScroll,
  TableSkeletonRows,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import {
  cancelAsk,
  type CredentialAskDto,
  type CredentialAskStatus,
  listCredentials,
  listMyAsks,
  resolveAsk,
} from "@/lib/core/admin-credentials";
import { type Resource, useResource } from "@/lib/use-resource";

import { CodedError } from "../../shared/coded-error";
import { shortDateTime } from "../../shared/date-text";
import { agentBinding, approvalBlocked } from "./agent-binding";
import { AgentLabel } from "./agent-label";
import { askFocusId } from "./ask-focus";

type Role = "owner" | "requester";

/** What the inbox shows of a credential: its name and the declared service. */
interface CredentialFacts {
  readonly name: string;
  readonly host: string | null;
}

const STATUS_TONE: Record<CredentialAskStatus, StatusTone> = {
  pending: "warn",
  approved: "ok",
  denied: "rest",
  expired: "rest",
  cancelled: "rest",
};

const rowId = (askId: string) => `credential-ask-${askId}`;

function AskActions({
  ask,
  credential,
  role,
  busy,
  onPlain,
  onApprove,
}: {
  ask: CredentialAskDto;
  credential: CredentialFacts | undefined;
  role: Role;
  busy: boolean;
  /** Deny and cancel: no dialog, the table shows a failure. */
  onPlain: (run: () => Promise<void>) => void;
  /** Approve: the dialog keeps a failure. */
  onApprove: (run: () => Promise<void>) => Promise<unknown>;
}) {
  const t = useTranslations("credentials");
  if (ask.status !== "pending") return null;
  const binding = agentBinding(ask.agent_id, ask.agent_name);
  // ADR-0394: the kernel would close the ask as expired instead of creating
  // a grant, so approving is not offered; only denying is.
  const blocked = approvalBlocked(binding, credential?.host);

  if (role === "requester") {
    return (
      <Button
        size={32}
        loading={busy}
        onClick={() => onPlain(() => cancelAsk(ask.id))}
      >
        {t("ask.cancel")}
      </Button>
    );
  }
  return (
    <Row gap={8}>
      {blocked ? (
        <span
          className="text-13 leading-[1.45] text-meta"
          title={t(`ask.blocked.${blocked}`)}
        >
          {t("ask.blocked.label")}
        </span>
      ) : (
        <ConfirmAction
          level={1}
          confirmVariant="primary"
          title={t("ask.approve_title")}
          confirmLabel={t("ask.approve")}
          onConfirm={() => onApprove(() => resolveAsk(ask.id, "approve"))}
          trigger={({ start }) => (
            <Button size={32} variant="primary" onClick={start}>
              {t("ask.approve")}
            </Button>
          )}
        >
          <span className="text-14 leading-[1.5] text-text">
            {binding.kind === "agent"
              ? t("ask.approve_text_agent", {
                  requester: ask.requester,
                  agent: binding.name ?? binding.id,
                  mode: t(`grant.mode.${ask.mode}`),
                })
              : t("ask.approve_text", {
                  requester: ask.requester,
                  mode: t(`grant.mode.${ask.mode}`),
                })}
            {credential?.host ? (
              <> {t("ask.approve_service", { host: credential.host })}</>
            ) : (
              !credential && <> {t("ask.approve_service_unknown")}</>
            )}
          </span>
        </ConfirmAction>
      )}
      <Button
        size={32}
        loading={busy}
        onClick={() => onPlain(() => resolveAsk(ask.id, "deny"))}
      >
        {t("ask.deny")}
      </Button>
    </Row>
  );
}

function AskTable({
  asks,
  credentials,
  role,
  focusId,
  loading,
  onChanged,
}: {
  asks: readonly CredentialAskDto[] | undefined;
  credentials: ReadonlyMap<string, CredentialFacts>;
  role: Role;
  focusId: string | null;
  loading: boolean;
  onChanged: () => Promise<unknown>;
}) {
  const t = useTranslations("credentials");
  const format = useFormatter();
  const [busyId, setBusyId] = useState<string | null>(null);
  // A kernel before ADR-0394 reports no agent at all: no column then.
  const showAgent = asks?.some((ask) => ask.agent_id !== undefined) ?? false;
  const [error, setError] = useState<unknown>(undefined);
  const errorCodes = {
    "credential_ask.forbidden": t("ask.error_forbidden"),
    "credential_ask.not_actionable": t("ask.error_not_actionable"),
    "credential_ask.not_found": t("ask.error_not_found"),
  };

  const plain = async (id: string, run: () => Promise<void>) => {
    setBusyId(id);
    setError(undefined);
    await run()
      .then(() => onChanged())
      .catch((cause: unknown) => setError(cause));
    setBusyId(null);
  };

  return (
    <>
      {error != null && <CodedError error={error} codes={errorCodes} />}
      <Pane flush>
        <TableScroll>
          <Table
            rowHeight={52}
            className={showAgent ? "min-w-1040" : "min-w-860"}
          >
            <thead>
              <tr>
                <Th>{t("ask.credential")}</Th>
                <Th className="w-200">
                  {role === "owner" ? t("ask.requester") : t("ask.owner")}
                </Th>
                {showAgent && <Th className="w-180">{t("ask.agent")}</Th>}
                <Th>{t("ask.purpose")}</Th>
                <Th className="w-110">{t("ask.mode")}</Th>
                <Th className="w-110">{t("ask.status")}</Th>
                <Th className="w-140">{t("ask.expires")}</Th>
                <Th className="w-200" />
              </tr>
            </thead>
            <tbody>
              {loading && !asks && (
                <TableSkeletonRows rows={2} columns={showAgent ? 8 : 7} />
              )}
              {asks?.map((ask) => {
                const credential = credentials.get(ask.credential_id);
                return (
                  <Tr
                    key={ask.id}
                    id={rowId(ask.id)}
                    selected={ask.id === focusId}
                  >
                    <Td strong>
                      {credential?.name ?? (
                        <Code color="text">{ask.credential_id}</Code>
                      )}
                      {credential && (
                        <>
                          <br />
                          <span className="text-13 leading-[1.45] font-normal text-meta">
                            {credential.host ? (
                              <Code size={12} color="meta">
                                {credential.host}
                              </Code>
                            ) : (
                              t("ask.no_service")
                            )}
                          </span>
                        </>
                      )}
                    </Td>
                    <Td>
                      <Code size={12} color="text">
                        {role === "owner" ? ask.requester : ask.owner}
                      </Code>
                    </Td>
                    {showAgent && (
                      <Td>
                        <AgentLabel
                          binding={agentBinding(ask.agent_id, ask.agent_name)}
                        />
                      </Td>
                    )}
                    <Td>{ask.purpose}</Td>
                    <Td>{t(`grant.mode.${ask.mode}`)}</Td>
                    <Td>
                      <Status tone={STATUS_TONE[ask.status]}>
                        {t(`ask.state.${ask.status}`)}
                      </Status>
                    </Td>
                    <Td>
                      <Code color="text">
                        {shortDateTime(ask.ask_expires_at, format)}
                      </Code>
                    </Td>
                    <Td>
                      <AskActions
                        ask={ask}
                        credential={credential}
                        role={role}
                        busy={busyId === ask.id}
                        onPlain={(run) => void plain(ask.id, run)}
                        onApprove={(run) =>
                          run().then(
                            () => onChanged(),
                            // The ask may have closed meanwhile: refresh the
                            // list, the dialog still shows the failure.
                            (cause: unknown) => {
                              void onChanged();
                              throw cause;
                            },
                          )
                        }
                      />
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        </TableScroll>
      </Pane>
    </>
  );
}

export function AsksPane({
  pending,
}: {
  pending: Resource<CredentialAskDto[]>;
}) {
  const t = useTranslations("credentials");
  const focusId = askFocusId(useSearchParams().get("ask"));
  const mine = useResource(() => listMyAsks());
  // Names and declared services only make the table readable; the inbox
  // works without them.
  const credentialList = useResource(() => listCredentials().catch(() => []));
  const credentials = new Map<string, CredentialFacts>(
    (credentialList.data ?? []).map((credential) => [
      credential.id,
      { name: credential.name, host: credential.broker?.host ?? null },
    ]),
  );

  const changed = () => Promise.all([pending.reload(), mine.reload()]);
  const ready = pending.data !== undefined && mine.data !== undefined;
  const focusMissing =
    focusId !== null &&
    ready &&
    !pending.data?.some((ask) => ask.id === focusId) &&
    !mine.data?.some((ask) => ask.id === focusId);

  useEffect(() => {
    if (focusId && ready)
      document
        .getElementById(rowId(focusId))
        ?.scrollIntoView?.({ block: "center" });
  }, [focusId, ready]);

  return (
    <>
      {focusMissing && (
        <InlineNotice tone="info" title={t("ask.focus_missing_title")}>
          {t("ask.focus_missing")}
        </InlineNotice>
      )}
      <Pane
        title={t("ask.inbox_title")}
        description={t("ask.inbox_hint")}
        flush
      >
        {pending.error != null && !pending.data ? (
          <ErrorBlock
            title={t("error.asks")}
            error={pending.error}
            onRetry={() => void pending.reload()}
          />
        ) : pending.data?.length === 0 ? (
          <EmptyState message={t("ask.inbox_empty")} />
        ) : (
          <AskTable
            asks={pending.data}
            credentials={credentials}
            role="owner"
            focusId={focusId}
            loading={pending.loading}
            onChanged={changed}
          />
        )}
      </Pane>
      <Pane title={t("ask.mine_title")} flush>
        {mine.error != null && !mine.data ? (
          <ErrorBlock
            title={t("error.asks")}
            error={mine.error}
            onRetry={() => void mine.reload()}
          />
        ) : mine.data?.length === 0 ? (
          <EmptyState message={t("ask.mine_empty")} />
        ) : (
          <AskTable
            asks={mine.data}
            credentials={credentials}
            role="requester"
            focusId={focusId}
            loading={mine.loading}
            onChanged={changed}
          />
        )}
      </Pane>
    </>
  );
}
