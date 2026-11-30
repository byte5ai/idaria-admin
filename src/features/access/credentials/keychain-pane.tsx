"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  ConfirmAction,
  EmptyState,
  ErrorBlock,
  Hint,
  Pane,
  Status,
  Table,
  TableScroll,
  TableSkeletonRows,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import {
  type CredentialDto,
  listCredentials,
  revokeCredential,
} from "@/lib/core/admin-credentials";
import { useResource } from "@/lib/use-resource";

import { rowProps } from "../../privacy/row-props";
import { CodedError } from "../../shared/coded-error";
import { shortDateTime } from "../../shared/date-text";
import { GrantList } from "./grant-list";

function brokerText(broker: NonNullable<CredentialDto["broker"]>): string {
  return `${broker.allowed_methods.join(",")} ${broker.host}${broker.path_prefixes.join(" ")}`;
}

function CredentialRow({
  credential,
  open,
  onToggle,
  onRevoke,
}: {
  credential: CredentialDto;
  open: boolean;
  onToggle: () => void;
  onRevoke: () => Promise<unknown>;
}) {
  const t = useTranslations("credentials");
  const format = useFormatter();
  const revoked = credential.revoked_at !== null;
  return (
    <Tr
      selected={open}
      muted={revoked}
      detail={open ? <GrantList credentialId={credential.id} /> : undefined}
      {...rowProps(onToggle)}
    >
      <Td strong>
        {credential.name}
        <br />
        <span className="text-13 leading-[1.45] text-meta">
          {t(`kind.${credential.kind}`)}
        </span>
      </Td>
      <Td>
        {credential.owner ? (
          <Code color="text">{credential.owner}</Code>
        ) : (
          t("keychain.no_owner")
        )}
      </Td>
      <Td>
        {credential.broker ? (
          <Code size={12} color="text">
            {brokerText(credential.broker)}
          </Code>
        ) : (
          <Hint>{t("keychain.no_broker")}</Hint>
        )}
      </Td>
      <Td>
        <Code color="text">{shortDateTime(credential.created_at, format)}</Code>
      </Td>
      <Td>
        {credential.revoked_at ? (
          <Status tone="down">
            {t("keychain.revoked_at", {
              date: shortDateTime(credential.revoked_at, format),
            })}
          </Status>
        ) : (
          <Status tone="ok">{t("keychain.active")}</Status>
        )}
      </Td>
      <Td onClick={(event) => event.stopPropagation()}>
        {credential.can_revoke && !revoked && (
          <ConfirmAction
            level={2}
            tone="down"
            title={t("keychain.revoke_title", { name: credential.name })}
            confirmLabel={t("keychain.revoke_confirm")}
            acknowledgeLabel={t("keychain.revoke_acknowledge")}
            onConfirm={onRevoke}
            trigger={({ start, busy }) => (
              <Button size={32} variant="danger" loading={busy} onClick={start}>
                {t("keychain.revoke")}
              </Button>
            )}
          >
            <span className="text-14 leading-[1.5] text-text">
              {t("keychain.revoke_text")}
            </span>
          </ConfirmAction>
        )}
      </Td>
    </Tr>
  );
}

export function KeychainPane() {
  const t = useTranslations("credentials");
  const credentials = useResource(() => listCredentials());
  const [openId, setOpenId] = useState<string | null>(null);
  const list = credentials.data;

  const revoke = (id: string) =>
    revokeCredential(id).then(() => credentials.reload());

  if (credentials.error != null && !list) {
    return (
      <CodedError
        title={t("error.list")}
        error={credentials.error}
        codes={{}}
        onRetry={() => void credentials.reload()}
      />
    );
  }
  if (list?.length === 0) {
    return (
      <EmptyState message={t("keychain.empty")} hint={t("keychain.hint")} />
    );
  }
  return (
    <>
      <Hint>{t("keychain.hint")}</Hint>
      {credentials.error != null && <ErrorBlock error={credentials.error} />}
      <Pane flush>
        <TableScroll>
          <Table rowHeight={52} className="min-w-860">
            <thead>
              <tr>
                <Th>{t("keychain.name")}</Th>
                <Th className="w-200">{t("keychain.owner")}</Th>
                <Th>{t("keychain.broker")}</Th>
                <Th className="w-140">{t("keychain.created")}</Th>
                <Th className="w-160">{t("keychain.state")}</Th>
                <Th className="w-120" />
              </tr>
            </thead>
            <tbody>
              {!list && <TableSkeletonRows rows={3} columns={6} />}
              {list?.map((credential) => (
                <CredentialRow
                  key={credential.id}
                  credential={credential}
                  open={credential.id === openId}
                  onToggle={() =>
                    setOpenId((current) =>
                      current === credential.id ? null : credential.id,
                    )
                  }
                  onRevoke={() =>
                    revoke(credential.id).catch(async (error: unknown) => {
                      await credentials.reload();
                      throw error;
                    })
                  }
                />
              ))}
            </tbody>
          </Table>
        </TableScroll>
      </Pane>
    </>
  );
}
