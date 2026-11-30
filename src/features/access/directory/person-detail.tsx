"use client";

import { useFormatter, useTranslations } from "next-intl";

import {
  Button,
  Code,
  ConfirmAction,
  ErrorBlock,
  Fact,
  FactGrid,
  Hint,
  Row,
  Skeleton,
  Stack,
} from "@/components/ui";
import {
  getDirectoryPerson,
  revokeDirectoryConnection,
  unlinkDirectoryIdentity,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { shortDateTime } from "../../shared/date-text";

function RemoveButton({
  label,
  title,
  text,
  confirmLabel,
  onConfirm,
}: {
  label: string;
  title: string;
  text: string;
  confirmLabel: string;
  onConfirm: () => Promise<unknown>;
}) {
  return (
    <ConfirmAction
      level={1}
      tone="down"
      title={title}
      confirmLabel={confirmLabel}
      onConfirm={onConfirm}
      trigger={({ start, busy }) => (
        <Button size={32} variant="danger" loading={busy} onClick={start}>
          {label}
        </Button>
      )}
    >
      <span className="text-14 leading-[1.5] text-text">{text}</span>
    </ConfirmAction>
  );
}

export function PersonDetail({ id }: { id: string }) {
  const t = useTranslations("directory");
  const format = useFormatter();
  const resource = useResource(() => getDirectoryPerson(id), [id]);
  const detail = resource.data;

  if (resource.error != null && !detail) {
    return (
      <ErrorBlock
        title={t("error.detail")}
        error={resource.error}
        onRetry={() => void resource.reload()}
      />
    );
  }
  if (!detail) return <Skeleton height={120} />;

  const { person } = detail;
  const name = person.displayName || person.upn || person.objectId;
  return (
    <Stack gap={16}>
      <FactGrid columns={3}>
        <Fact label={t("detail.synced")}>
          {shortDateTime(person.syncedAt, format)}
        </Fact>
        {person.deprovisionedAt && (
          <Fact label={t("detail.deprovisioned")}>
            {shortDateTime(person.deprovisionedAt, format)}
          </Fact>
        )}
        <Fact label={t("detail.web_login")}>
          {detail.webLogin ? detail.webLogin.email : t("detail.no_web_login")}
        </Fact>
      </FactGrid>
      <Stack gap={8}>
        <span className="text-13 font-medium text-meta">
          {t("detail.linked")}
        </span>
        {detail.linkedIdentities.length === 0 && (
          <Hint>{t("detail.no_links")}</Hint>
        )}
        {detail.linkedIdentities.map((identity) => (
          <Row
            key={`${identity.channelType}:${identity.channelUserId}`}
            gap={12}
            justify="between"
          >
            <span className="text-14 text-text">
              {identity.channelType}{" "}
              <Code color="text">{identity.channelUserId}</Code>
            </span>
            <RemoveButton
              label={t("detail.unlink")}
              title={t("confirm.unlink_title", { name })}
              text={t("confirm.unlink_text")}
              confirmLabel={t("detail.unlink")}
              onConfirm={() =>
                unlinkDirectoryIdentity(id, identity).then(() =>
                  resource.reload(),
                )
              }
            />
          </Row>
        ))}
      </Stack>
      <Stack gap={8}>
        <span className="text-13 font-medium text-meta">
          {t("detail.connections")}
        </span>
        {detail.connections.length === 0 && (
          <Hint>{t("detail.no_connections")}</Hint>
        )}
        {detail.connections.map((connection) => (
          <Row key={connection.serverId} gap={12} justify="between">
            <span className="text-14 text-text">{connection.serverName}</span>
            <RemoveButton
              label={t("detail.revoke")}
              title={t("confirm.revoke_title", {
                server: connection.serverName,
                name,
              })}
              text={t("confirm.revoke_text")}
              confirmLabel={t("detail.revoke")}
              onConfirm={() =>
                revokeDirectoryConnection(id, connection.serverId).then(() =>
                  resource.reload(),
                )
              }
            />
          </Row>
        ))}
      </Stack>
      {person.status === "deprovisioned" && (
        <Hint>{t("detail.purge_hint")}</Hint>
      )}
    </Stack>
  );
}
