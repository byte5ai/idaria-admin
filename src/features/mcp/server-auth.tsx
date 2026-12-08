"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import {
  Button,
  ConfirmAction,
  CopyValue,
  DegradedSection,
  Field,
  Hint,
  InlineNotice,
  Row,
  SecretInput,
  Segmented,
  Stack,
  Status,
  TextInput,
  TextLink,
} from "@/components/ui";
import {
  authorizeMcpServer,
  disconnectMcpServer,
  type McpAuthStatus,
  type McpDelegation,
  type McpServerNode,
  setMcpOAuthClient,
  setMcpServerDelegation,
} from "@/lib/core/agent-builder";
import type { Resource } from "@/lib/use-resource";

import { McpError } from "./mcp-error";
import { safeHttpUrl } from "./mcp-lib";

const LABEL = "text-13 font-medium text-meta";

export function ServerAuth({
  server,
  auth,
  onConnected,
}: {
  server: McpServerNode;
  auth: Resource<McpAuthStatus>;
  onConnected: () => void;
}) {
  const t = useTranslations("mcp");
  const status = auth.data;
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [askedClient, setAskedClient] = useState(false);
  // A link, not a popup: `window.open` after an await gets blocked.
  const [authorizeUrl, setAuthorizeUrl] = useState<string>();
  const [issuerOverride, setIssuerOverride] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();

  const connected = status?.connected ?? false;
  useEffect(() => {
    if (!authorizeUrl || connected) return undefined;
    const onFocus = () => void auth.reload();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
    // `reload` is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authorizeUrl, connected]);

  const wasConnected = useRef<boolean | undefined>(undefined);
  useEffect(() => {
    if (wasConnected.current === false && connected) onConnected();
    wasConnected.current = status?.connected;
    // Only the change to connected counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status?.connected]);

  if (auth.error && !status) {
    return (
      <DegradedSection
        title={t("auth.title")}
        reason={t("error.auth_status_failed")}
        onRetry={() => void auth.reload()}
      />
    );
  }
  if (!status || server.transport === "stdio") return <div />;
  // "Not protected" can also mean the server's metadata did not answer in time,
  // so this stays visible: otherwise the way to connect silently disappears.
  if (!status.protected) {
    return (
      <Stack gap={10} className="min-w-0">
        <span className={LABEL}>{t("auth.title")}</span>
        <Status tone="neutral">{t("auth.not_detected")}</Status>
        <Hint>{t("auth.not_detected_hint")}</Hint>
        <Row gap={14}>
          <Button size={32} onClick={() => void auth.reload()}>
            {t("button.check_status")}
          </Button>
        </Row>
      </Stack>
    );
  }

  const host = status.issuerHost ?? status.issuer;
  const issuer = status.issuer ?? issuerOverride;
  const link = safeHttpUrl(authorizeUrl);
  const showClientForm =
    !connected && !link && (status.needsClient || askedClient);

  const connect = async () => {
    setBusy(true);
    setError(undefined);
    await authorizeMcpServer(server.id)
      .then((result) => {
        if (result.needsClient) {
          setAskedClient(true);
          setIssuerOverride(result.issuer ?? null);
        } else if (result.authorizeUrl) {
          setAskedClient(false);
          setAuthorizeUrl(result.authorizeUrl);
        }
        return result;
      })
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  };

  const saveClient = async () => {
    if (!issuer) return;
    setBusy(true);
    setError(undefined);
    await setMcpOAuthClient(issuer, clientId.trim(), clientSecret.trim())
      .then(async () => {
        setClientId("");
        setClientSecret("");
        setAskedClient(false);
        await auth.reload();
        await connect();
        return issuer;
      })
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  };

  const disconnect = async () => {
    setBusy(true);
    setError(undefined);
    setAuthorizeUrl(undefined);
    await disconnectMcpServer(server.id)
      .then(auth.reload)
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  };

  return (
    <Stack gap={10} className="min-w-0">
      <span className={LABEL}>{t("auth.title")}</span>
      {connected ? (
        <Status tone="ok">{t("auth.connected")}</Status>
      ) : (
        <Status tone="warn">{t("auth.not_connected")}</Status>
      )}
      {status.acquisitionMode && status.acquisitionMode !== "stored" && (
        <Hint>{t(`auth.mode_${status.acquisitionMode}`)}</Hint>
      )}

      {status.cimdSupported && status.acquisitionMode !== "cimd" && (
        <Hint>
          {t("auth.cimd_unreachable")}
          {status.cimdBlockedReason &&
            ` ${t("auth.cimd_reason", { reason: status.cimdBlockedReason })}`}
        </Hint>
      )}

      {showClientForm && (
        <>
          <Hint>{t("auth.client_needed")}</Hint>
          {status.redirectUri && (
            <CopyValue
              value={status.redirectUri}
              label={t("auth.copy_redirect")}
            />
          )}
          <Field label={t("auth.client_id")}>
            <TextInput
              mono
              value={clientId}
              onChange={(event) => setClientId(event.target.value)}
            />
          </Field>
          <Field
            label={t("auth.client_secret")}
            qualifier={t("auth.client_secret_qualifier")}
            hint={t("auth.client_secret_hint")}
          >
            <SecretInput
              value={clientSecret}
              onChange={(event) => setClientSecret(event.target.value)}
            />
            {!clientSecret && <Hint>{t("auth.client_secret_unset")}</Hint>}
          </Field>
        </>
      )}

      {!connected &&
        !showClientForm &&
        !link &&
        (status.acquisitionMode === "cimd" || status.brokered || host) && (
          <Hint>
            {status.acquisitionMode === "cimd"
              ? t("auth.hint_cimd")
              : status.brokered
                ? t("auth.hint_brokered")
                : t("auth.hint_delegated", { host: host ?? "" })}
          </Hint>
        )}

      <Row gap={14}>
        {connected && (
          <Button
            variant="ghost"
            size={32}
            loading={busy}
            onClick={() => void disconnect()}
          >
            {t("button.disconnect")}
          </Button>
        )}
        {showClientForm && (
          <Button
            variant="primary"
            size={32}
            loading={busy}
            disabled={!clientId.trim() || !issuer}
            onClick={() => void saveClient()}
          >
            {t("button.save_and_connect")}
          </Button>
        )}
        {!connected && !showClientForm && !link && (
          <Button size={32} loading={busy} onClick={() => void connect()}>
            {t("button.connect")}
          </Button>
        )}
        {!connected && link && (
          <>
            <TextLink href={link} external icon="external">
              {host
                ? t("auth.continue_login", { host })
                : t("auth.continue_login_unknown")}
            </TextLink>
            <Button
              variant="ghost"
              size={32}
              onClick={() => void auth.reload()}
            >
              {t("button.check_status")}
            </Button>
          </>
        )}
      </Row>
      {!connected && link && <Hint>{t("auth.after_login")}</Hint>}
      {Boolean(error) && <McpError error={error} />}
    </Stack>
  );
}

export function ServerDelegation({
  server,
  delegation,
  identityResolved,
  onChanged,
}: {
  server: McpServerNode;
  delegation: McpDelegation;
  identityResolved: boolean | undefined;
  onChanged: () => Promise<void>;
}) {
  const t = useTranslations("mcp");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();

  // Back to per user needs no question; the kernel takes it as is.
  const toPerUser = async () => {
    if (busy || delegation === "per_user") return;
    setBusy(true);
    setError(undefined);
    await setMcpServerDelegation(server.id, "per_user")
      .then(onChanged)
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  };

  // ADR-0208 — `service` hits every caller of the server, so the kernel wants
  // `confirm: true`; it is sent only from the dialog, which shows a refusal.
  const toService = () =>
    setMcpServerDelegation(server.id, "service", { confirm: true }).then(
      onChanged,
    );

  return (
    <Stack gap={10} className="min-w-0">
      <span className={LABEL}>{t("delegation.title")}</span>
      <ConfirmAction
        level={1}
        tone="warn"
        title={t("confirm.service_title", { name: server.name })}
        confirmLabel={t("button.switch_to_service")}
        onConfirm={toService}
        trigger={({ start }) => (
          <Segmented<McpDelegation>
            aria-label={t("delegation.title")}
            value={delegation}
            onChange={(next) => {
              if (busy || next === delegation) return;
              setError(undefined);
              if (next === "service") start();
              else void toPerUser();
            }}
            options={[
              { value: "per_user", label: t("delegation.per_user") },
              { value: "service", label: t("delegation.service") },
            ]}
          />
        )}
      >
        <Hint>{t("confirm.service_text")}</Hint>
      </ConfirmAction>
      <Hint>
        {delegation === "per_user"
          ? t("delegation.per_user_text")
          : t("delegation.service_text")}
      </Hint>
      {delegation === "per_user" && identityResolved === false && (
        <InlineNotice
          tone="warn"
          title={t("delegation.no_identity_title", { server: server.name })}
        >
          {t("delegation.no_identity_text")}
        </InlineNotice>
      )}
      {Boolean(error) && <McpError error={error} />}
    </Stack>
  );
}
