"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ConfirmAction,
  ErrorBlock,
  Hint,
  Mono,
  Pane,
  Row,
  Select,
  Skeleton,
  Status,
  Table,
  TableScroll,
  Td,
  Th,
} from "@/components/ui";
import { listCredentials } from "@/lib/core/admin-credentials";
import {
  grantAgentCredential,
  listAgentCredentialGrants,
  removeAgentCredentialGrant,
} from "@/lib/core/agent-credential-grants";
import { useResource } from "@/lib/use-resource";

import { useErrorText } from "../shared/use-error-text";

/**
 * #2320 — named credentials this agent may use through the credential broker
 * (ADR-0290). A grant shares no secret: the turn's own account still needs
 * its own grant (ADR-0102, ADR-0355).
 */
export function CredentialGrantsPane({
  slug,
  onChanged,
}: {
  slug: string;
  /** After a change, so the page can re-read the agent's reach. */
  onChanged?: () => void;
}) {
  const t = useTranslations("agent_detail");
  const format = useFormatter();
  const errorText = useErrorText("credential.error", "agent_detail");
  const grants = useResource(() => listAgentCredentialGrants(slug), [slug]);
  const keychain = useResource(() => listCredentials(), []);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (grants.error !== undefined && !grants.data) {
    return (
      <ErrorBlock
        title={t("credential.title")}
        what={errorText(grants.error)}
        error={grants.error}
        onRetry={() => void grants.reload()}
      />
    );
  }

  const granted = new Set((grants.data ?? []).map((g) => g.credentialId));
  const offer = (keychain.data ?? []).filter(
    (credential) =>
      credential.revoked_at === null && !granted.has(credential.id),
  );

  async function add() {
    setBusy(true);
    setError(null);
    await grantAgentCredential(slug, selected)
      .then(async () => {
        setSelected("");
        await grants.reload();
        onChanged?.();
      })
      .catch((cause: unknown) => setError(errorText(cause)));
    setBusy(false);
  }

  return (
    <Pane
      flush
      title={t("credential.title")}
      description={t("credential.hint")}
    >
      {!grants.data ? (
        <div className="p-18">
          <Skeleton height={88} />
        </div>
      ) : grants.data.length === 0 ? (
        <div className="px-18 pb-14">
          <Hint>{t("credential.empty")}</Hint>
        </div>
      ) : (
        <TableScroll>
          <Table rowHeight={52}>
            <thead>
              <tr>
                <Th>{t("credential.table_name")}</Th>
                <Th className="w-120">{t("credential.table_kind")}</Th>
                <Th>{t("credential.table_host")}</Th>
                <Th>{t("credential.table_granted")}</Th>
                <Th className="w-120" />
              </tr>
            </thead>
            <tbody>
              {grants.data.map((grant) => (
                <tr key={grant.credentialId}>
                  <Td strong>
                    <div className="flex flex-col gap-2">
                      <span className="text-14 font-medium text-ink">
                        {grant.name ?? <Mono>{grant.credentialId}</Mono>}
                      </span>
                      {grant.revoked && (
                        <Status tone="down" size={12}>
                          {t("credential.revoked")}
                        </Status>
                      )}
                    </div>
                  </Td>
                  <Td>
                    {grant.kind && t.has(`credential.kind.${grant.kind}`)
                      ? t(`credential.kind.${grant.kind}`)
                      : (grant.kind ?? t("credential.unknown"))}
                  </Td>
                  <Td>
                    {grant.host ? (
                      <Mono size={12}>{grant.host}</Mono>
                    ) : (
                      <Hint>{t("credential.no_host")}</Hint>
                    )}
                  </Td>
                  <Td>
                    <Hint>
                      {t("credential.granted_by", {
                        who: grant.grantedBy,
                        date: format.dateTime(new Date(grant.grantedAt), {
                          dateStyle: "medium",
                        }),
                      })}
                    </Hint>
                  </Td>
                  <Td align="right">
                    <ConfirmAction
                      level={1}
                      tone="warn"
                      title={t("credential.remove_title", {
                        name: grant.name ?? grant.credentialId,
                      })}
                      confirmLabel={t("credential.remove")}
                      onConfirm={() =>
                        removeAgentCredentialGrant(
                          slug,
                          grant.credentialId,
                        ).then(async () => {
                          await grants.reload();
                          onChanged?.();
                        })
                      }
                      trigger={({ start }) => (
                        <Button size={32} variant="ghost" onClick={start}>
                          {t("credential.remove")}
                        </Button>
                      )}
                    >
                      {t("credential.remove_body")}
                    </ConfirmAction>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableScroll>
      )}
      <div className="flex flex-col gap-10 border-t border-line px-18 py-14">
        <Row align="end">
          <Select
            className="w-420"
            aria-label={t("credential.add_label")}
            disabled={offer.length === 0 || busy}
            placeholder={
              keychain.error !== undefined
                ? t("credential.keychain_unavailable")
                : offer.length === 0
                  ? t("credential.none_left")
                  : t("credential.choose")
            }
            value={selected}
            options={offer.map((credential) => ({
              value: credential.id,
              label: credential.name,
              description: credential.broker
                ? t("credential.option_host", { host: credential.broker.host })
                : undefined,
            }))}
            onChange={setSelected}
          />
          <Button
            disabled={selected === ""}
            loading={busy}
            onClick={() => void add()}
          >
            {t("credential.add")}
          </Button>
        </Row>
        {error && <ErrorBlock what={error} />}
      </div>
    </Pane>
  );
}
