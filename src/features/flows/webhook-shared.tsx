"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import {
  Button,
  ConfirmAction,
  ErrorBlock,
  Menu,
  Pane,
  SecretOnce,
  Status,
} from "@/components/ui";
import { ApiError } from "@/lib/core/api";

import { apiCode } from "./api";

export type RevealedSecret = { id: string; secret: string };

/** Readable text per server code; the raw message stays in the details. */
export function WebhookFailure({ error }: { error: unknown }) {
  const t = useTranslations("webhooks");
  const code = apiCode(error);
  const what =
    code === "conductor.webhook_url_forbidden"
      ? t("error.url_forbidden")
      : code === "conductor.invalid_input"
        ? t("error.invalid_input")
        : code === "conductor.not_found"
          ? t("error.not_found")
          : code === "conductor.webhooks_unavailable"
            ? t("error.unavailable")
            : code?.startsWith("conductor.") && code.endsWith("_failed")
              ? t("error.server_failed")
              : error instanceof ApiError
                ? t("error.request_failed", { status: error.status })
                : t("error.unexpected");
  return <ErrorBlock error={error} what={what} />;
}

export function EnabledStatus({ enabled }: { enabled: boolean }) {
  const t = useTranslations("webhooks");
  return enabled ? (
    <Status tone="ok">{t("status.enabled")}</Status>
  ) : (
    <Status tone="rest">{t("status.disabled")}</Status>
  );
}

/** Secret outside the row: the way out must survive a vanished row. */
export function SecretPane({
  secret,
  onConfirm,
}: {
  secret: RevealedSecret;
  onConfirm: () => void;
}) {
  const t = useTranslations("webhooks");
  return (
    <Pane tone="ok" title={t("secret.title")}>
      <SecretOnce
        value={secret.secret}
        message={t("secret.message")}
        confirmLabel={t("secret.confirm")}
        blockedHint={t("secret.blocked")}
        onConfirm={onConfirm}
      />
    </Pane>
  );
}

export function RowActions({
  enabled,
  busy,
  historyOpen,
  secretOpen,
  deleteTitle,
  deleteBody,
  onHistory,
  onToggle,
  onRotate,
  onDelete,
}: {
  enabled: boolean;
  busy: boolean;
  historyOpen: boolean;
  secretOpen: boolean;
  deleteTitle: ReactNode;
  deleteBody: ReactNode;
  onHistory: () => void;
  onToggle: () => void;
  onRotate: () => void;
  onDelete: () => Promise<unknown>;
}) {
  const t = useTranslations("webhooks");
  return (
    <div className="flex min-w-0 items-center justify-end gap-6">
      <Button size={32} variant="ghost" onClick={onHistory}>
        {historyOpen ? t("action.hide_history") : t("action.history")}
      </Button>
      <ConfirmAction
        level={1}
        tone="down"
        title={deleteTitle}
        confirmLabel={t("action.delete")}
        onConfirm={onDelete}
        trigger={({ start }) => (
          <Menu
            label={t("action.menu")}
            items={[
              {
                label: enabled ? t("action.disable") : t("action.enable"),
                disabled: busy,
                onSelect: onToggle,
              },
              {
                label: t("action.rotate"),
                disabled: busy || secretOpen,
                onSelect: onRotate,
              },
              { label: t("action.delete"), danger: true, onSelect: start },
            ]}
          />
        )}
      >
        {deleteBody}
      </ConfirmAction>
    </div>
  );
}
