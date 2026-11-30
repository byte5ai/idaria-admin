"use client";

import { useFormatter, useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";

import {
  Button,
  Code,
  ConfirmAction,
  ErrorBlock,
  Hint,
  Menu,
  type MenuItem,
  Monogram,
  Row,
  SecretInput,
  Stack,
  Status,
  TextLink,
} from "@/components/ui";
import {
  type AdminProvider,
  ApiError,
  type ModelRefreshResult,
  patchSettings,
  refreshProviderModels,
  verifyProvider,
} from "@/lib/core/api";
import { serverFieldErrors } from "@/lib/core/api-error-message";
import { isErrorHelpCode, resolveErrorHelp } from "@/lib/core/error-help";
import { deriveInitials } from "@/lib/core/plugin-initials";

import { useRelativeTime } from "./format";
import { ChatgptConnectModal } from "./llm-chatgpt-connect";
import { MODEL_CLASS_ORDER } from "./llm-model-options";

function keyEnv(id: string): string {
  return `${id.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}_API_KEY`;
}

const UNVERIFIED_REASON = new Set([
  "forbidden",
  "non_json_response",
  "unexpected_body",
  "http_error",
  "network_error",
  "no_probe",
  "not_checked",
]);

const REFRESH_KEY: Record<ModelRefreshResult["status"], string> = {
  discovered: "provider.refresh_discovered",
  "unknown-provider": "provider.refresh_unsupported",
  "no-discovery-rules": "provider.refresh_unsupported",
  "no-adapter": "provider.refresh_unsupported",
  "no-credentials": "provider.refresh_no_credentials",
  empty: "provider.refresh_empty",
  failed: "provider.refresh_failed",
};

/** „ChatGPT“ would otherwise read as „CG“. */
const MONOGRAM: Record<string, string> = { "openai-chatgpt": "GP" };

function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-keycap border border-line-strong px-6 py-0 text-12 leading-18 text-meta">
      {children}
    </span>
  );
}

function SaveError({ error, fieldKey }: { error: unknown; fieldKey: string }) {
  const t = useTranslations("system_llm");
  if (error === undefined || error === null) return null;
  if (typeof error === "string") return <ErrorBlock what={error} />;
  const field = serverFieldErrors(error).find((item) => item.key === fieldKey);
  if (!field) return <ErrorBlock error={error} />;
  if (isErrorHelpCode(field.code)) {
    return (
      <ErrorBlock
        error={new ApiError(400, "", JSON.stringify({ code: field.code }))}
      />
    );
  }
  return (
    <Stack gap={6}>
      <ErrorBlock error={error} />
      <Hint>{t("provider.save_reason", { reason: field.message })}</Hint>
    </Stack>
  );
}

function useStatusWord(
  provider: AdminProvider,
  keyless: boolean,
  now: number | null,
) {
  const t = useTranslations("system_llm");
  const ago = useRelativeTime();
  const hasKey = provider.hasKey ?? provider.connected;

  if (provider.toolLess) {
    if (provider.installed === false) {
      return <Status tone="rest">{t("provider.cli_missing")}</Status>;
    }
    return provider.connected ? (
      <Status tone="ok">{t("provider.signed_in")}</Status>
    ) : (
      <Status tone="rest">{t("provider.not_signed_in")}</Status>
    );
  }
  if (provider.oauthConnect) {
    return provider.connected ? (
      <Status tone="ok">{t("provider.connected")}</Status>
    ) : (
      <Status tone="rest">{t("provider.not_connected")}</Status>
    );
  }
  switch (provider.status) {
    case "verified":
      return (
        <Status tone="ok">
          {provider.verifiedAt
            ? t("provider.verified_at", { time: ago(provider.verifiedAt, now) })
            : t("provider.verified")}
        </Status>
      );
    case "invalid":
      return <Status tone="down">{t("provider.rejected")}</Status>;
    case "no_key":
      return <Status tone="rest">{t("provider.no_key")}</Status>;
    default:
      return keyless && !hasKey ? (
        <Status tone="neutral">{t("provider.unchecked")}</Status>
      ) : (
        <Status tone="warn">{t("provider.stored_unchecked")}</Status>
      );
  }
}

function useMetaLine(
  provider: AdminProvider,
  keyless: boolean,
  now: number | null,
): ReactNode[] {
  const t = useTranslations("system_llm");
  const tGlobal = useTranslations("global");
  const ago = useRelativeTime();
  const format = useFormatter();
  const parts: ReactNode[] = [];

  if (provider.toolLess) {
    parts.push(
      provider.installed === false
        ? t("provider.cli_missing_reason")
        : t("provider.cli_meta"),
    );
    return parts;
  }
  if (provider.oauthConnect) {
    parts.push(t("provider.oauth_notice"));
    return parts;
  }

  if (provider.status === "invalid") {
    // The code resolves to a sentence (old UI: `ErrorHelp`); an unknown code,
    // or a pre-code middleware's English sentence, stays raw.
    const help = resolveErrorHelp(provider.verifyErrorCode, (key) =>
      tGlobal(key.replace(/^errorHelp\./, "error_help.")),
    );
    const reason = provider.verifyErrorCode ?? provider.verifyError;
    if (help) {
      parts.push(`${help.what} ${help.next}`);
    } else if (reason) {
      parts.push(
        t.rich("provider.reason", {
          reason,
          code: (chunks) => <Code color="text">{chunks}</Code>,
        }),
      );
    }
  }
  if (provider.cooldown) {
    parts.push(
      <span
        key="cooldown"
        title={t("provider.cooldown_reason", {
          reason: provider.cooldown.reason,
        })}
      >
        {t("provider.cooldown", {
          time: format.dateTime(new Date(provider.cooldown.until), {
            timeStyle: "short",
          }),
        })}
      </span>,
    );
  }
  if (provider.status === "invalid") {
    parts.push(
      <TextLink key="help" href="/help" icon="help">
        {t("provider.help")}
      </TextLink>,
    );
    return parts;
  }
  if (
    provider.status === "unverified" &&
    provider.verifyReason &&
    UNVERIFIED_REASON.has(provider.verifyReason)
  ) {
    parts.push(t(`provider.unverified_${provider.verifyReason}`));
  }
  if (keyless) parts.push(t("provider.keyless"));

  if (provider.models.length === 0 && keyless) return parts;
  const models = t("provider.model_count", { count: provider.models.length });
  const discoveredAt =
    provider.modelsSource === "discovered"
      ? provider.modelsDiscoveredAt
      : undefined;
  if (discoveredAt) {
    parts.push(models, t("provider.live", { time: ago(discoveredAt, now) }));
  } else {
    parts.push(t("provider.seed"), models);
  }
  for (const cls of MODEL_CLASS_ORDER) {
    const target = provider.classDefaults?.[cls];
    if (target) {
      parts.push(`${t(`assignment.class_${cls}`)} → ${target}`);
    }
  }
  return parts;
}

export function ProviderRow({
  provider,
  now,
  onReload,
  onShowSubscriptions,
}: {
  provider: AdminProvider;
  now: number | null;
  onReload: () => Promise<void>;
  onShowSubscriptions: () => void;
}) {
  const t = useTranslations("system_llm");
  const [editing, setEditing] = useState(false);
  const [keyValue, setKeyValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(undefined);
  const [verifying, setVerifying] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refresh, setRefresh] = useState<ModelRefreshResult | undefined>();
  const [oauthOpen, setOauthOpen] = useState(false);

  const envKey = keyEnv(provider.id);
  const keyless =
    provider.requiresApiKey === false &&
    !provider.toolLess &&
    !provider.oauthConnect;
  const hasStoredKey = provider.hasKey ?? provider.connected;
  const canProbe =
    !provider.toolLess &&
    !provider.oauthConnect &&
    provider.status !== "no_key";
  const canRefresh = !provider.toolLess && provider.status !== "no_key";

  const status = useStatusWord(provider, keyless, now);
  const meta = useMetaLine(provider, keyless, now);

  const runVerify = async () => {
    setVerifying(true);
    // An unreachable probe stays `unverified`; never report it as a bad key.
    await verifyProvider(provider.id)
      .then((result) => result)
      .catch(() => undefined);
    await onReload();
    setVerifying(false);
  };

  const runRefresh = async () => {
    setRefreshing(true);
    setRefresh(undefined);
    await refreshProviderModels(provider.id)
      .then((result) => {
        setRefresh(result);
        return result;
      })
      .catch((cause: unknown) => {
        setRefresh({
          providerId: provider.id,
          status: "failed",
          models: 0,
          dropped: [],
          at: new Date().toISOString(),
          error: cause instanceof Error ? cause.message : undefined,
        });
      });
    await onReload();
    setRefreshing(false);
  };

  const closeEditor = () => {
    setEditing(false);
    setKeyValue("");
    setSaveError(undefined);
  };

  const saveKey = async () => {
    const value = keyValue.trim();
    if (value.length === 0) return;
    setSaving(true);
    setSaveError(undefined);
    const saved = await patchSettings([{ key: envKey, value }])
      .then((res) => {
        const field = res.errors.find((item) => item.key === envKey);
        if (field) setSaveError(field.message);
        return !field;
      })
      .catch((cause: unknown) => {
        setSaveError(cause);
        return false;
      });
    setSaving(false);
    if (saved) {
      closeEditor();
      await runVerify();
    }
  };

  const removeKey = async () => {
    setSaveError(undefined);
    await patchSettings([{ key: envKey, value: null }]).then(async (res) => {
      const field = res.errors.find((item) => item.key === envKey);
      if (field) throw new Error(field.message);
      await onReload();
      return res;
    });
  };

  const testLabel = verifying
    ? t("provider.testing")
    : keyless
      ? t("provider.test_connection")
      : t("provider.test_key");
  const refreshLabel = refreshing
    ? t("provider.refreshing")
    : t("provider.refresh_models");

  const editItem: MenuItem = {
    label: hasStoredKey
      ? t("provider.change_key")
      : t("provider.add_key_optional"),
    onSelect: () => setEditing(true),
  };

  const keyActions = (): ReactNode => {
    if (!hasStoredKey && !keyless) {
      return (
        <Button size={32} onClick={() => setEditing(true)}>
          {t("provider.add_key")}
        </Button>
      );
    }
    const removeControl = (start: () => void): MenuItem[] =>
      hasStoredKey
        ? [{ label: t("provider.remove_key"), danger: true, onSelect: start }]
        : [];
    const rejected = provider.status === "invalid";
    const menuItems = (start: () => void): MenuItem[] => {
      const extra: MenuItem[] = [];
      if (rejected && canProbe) {
        extra.push({
          label: testLabel,
          onSelect: () => void runVerify(),
          disabled: verifying,
        });
      }
      if ((rejected || keyless) && canRefresh) {
        extra.push({
          label: refreshLabel,
          onSelect: () => void runRefresh(),
          disabled: refreshing,
        });
      }
      if (!rejected) extra.push(editItem);
      return [...extra, ...removeControl(start)];
    };
    return (
      <>
        {rejected ? (
          <Button size={32} onClick={() => setEditing(true)}>
            {t("provider.change_key")}
          </Button>
        ) : (
          <>
            {canProbe && (
              <Button
                variant="ghost"
                size={32}
                loading={verifying}
                onClick={() => void runVerify()}
              >
                {testLabel}
              </Button>
            )}
            {canRefresh && !keyless && (
              <Button
                variant="ghost"
                size={32}
                loading={refreshing}
                onClick={() => void runRefresh()}
              >
                {refreshLabel}
              </Button>
            )}
          </>
        )}
        <ConfirmAction
          level={1}
          tone="warn"
          title={t("provider.remove_title", { provider: provider.label })}
          confirmLabel={t("provider.remove_key")}
          onConfirm={removeKey}
          trigger={({ start }) => (
            <Menu
              label={
                rejected
                  ? t("provider.more_actions")
                  : t("provider.key_actions")
              }
              items={menuItems(start)}
            />
          )}
        >
          {t("provider.remove_body")}
        </ConfirmAction>
      </>
    );
  };

  const actions = (): ReactNode => {
    if (provider.oauthConnect) {
      return (
        <>
          {canRefresh && (
            <Button
              variant="ghost"
              size={32}
              loading={refreshing}
              onClick={() => void runRefresh()}
            >
              {refreshLabel}
            </Button>
          )}
          <Button
            size={32}
            variant={provider.connected ? "ghost" : "secondary"}
            onClick={() => setOauthOpen(true)}
          >
            {provider.connected
              ? t("provider.oauth_reconnect")
              : t("provider.oauth_connect")}
          </Button>
        </>
      );
    }
    if (provider.toolLess) {
      if (provider.installed === false) {
        return (
          <Button size={32} disabled title={t("provider.cli_missing_reason")}>
            {t("provider.sign_in")}
          </Button>
        );
      }
      return provider.connected ? (
        <Button variant="ghost" size={32} onClick={onShowSubscriptions}>
          {t("provider.manage")}
        </Button>
      ) : (
        <Button size={32} onClick={onShowSubscriptions}>
          {t("provider.sign_in")}
        </Button>
      );
    }
    return editing ? null : keyActions();
  };

  const refreshKey = refresh ? REFRESH_KEY[refresh.status] : undefined;

  return (
    <div className="border-b border-b-line">
      <div className="grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-14 px-16 py-14">
        <Monogram size={36}>
          {MONOGRAM[provider.id] ?? deriveInitials(provider.label)}
        </Monogram>
        <div className="flex min-w-0 flex-col gap-4">
          <span className="flex flex-wrap items-baseline gap-12">
            <span className="text-15 font-medium text-ink">
              {provider.label}
            </span>
            {status}
            {provider.euHosted && <Tag>{t("provider.eu_hosted")}</Tag>}
            {provider.toolLess && <Tag>{t("provider.tool_less")}</Tag>}
          </span>
          <span className="text-13 leading-[1.45] text-meta">
            {meta.map((part, index) => (
              <span key={index}>
                {index > 0 && " · "}
                {part}
              </span>
            ))}
          </span>
          {provider.unclassifiedModels &&
            provider.unclassifiedModels.length > 0 && (
              <Hint>
                {t("provider.unclassified", {
                  count: provider.unclassifiedModels.length,
                  models: provider.unclassifiedModels.join(", "),
                })}
              </Hint>
            )}
          {refresh && refreshKey && (
            <Hint>
              {refresh.status === "failed" && !refresh.error
                ? t("provider.refresh_failed_unknown")
                : t(refreshKey, {
                    count: refresh.models,
                    error: refresh.error ?? "",
                  })}
            </Hint>
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-6">{actions()}</div>
      </div>
      {editing && (
        <div className="px-16 pb-14 pl-70">
          <Stack gap={8}>
            <Row gap={8}>
              <SecretInput
                aria-label={t("provider.key_label", {
                  provider: provider.label,
                })}
                className="w-360"
                value={keyValue}
                placeholder={t("provider.key_placeholder")}
                autoFocus
                onChange={(event) => {
                  setKeyValue(event.target.value);
                  setSaveError(undefined);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void saveKey();
                }}
              />
              <Button
                variant="primary"
                loading={saving}
                disabled={keyValue.trim().length === 0}
                onClick={() => void saveKey()}
              >
                {t("provider.save_key")}
              </Button>
              <Button variant="ghost" disabled={saving} onClick={closeEditor}>
                {t("provider.cancel")}
              </Button>
            </Row>
          </Stack>
        </div>
      )}
      {!provider.toolLess && Boolean(saveError) && (
        <div className="px-16 pb-14 pl-70">
          <SaveError error={saveError} fieldKey={envKey} />
        </div>
      )}
      {oauthOpen && (
        <ChatgptConnectModal
          providerId={provider.id}
          onClose={() => setOauthOpen(false)}
          onConnected={() => {
            setOauthOpen(false);
            void onReload();
          }}
        />
      )}
    </div>
  );
}
