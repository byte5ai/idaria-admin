"use client";

import { useFormatter, useTranslations } from "next-intl";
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

/**
 * A secret shown once. `previousUntil` is set after a rotation that keeps the
 * old secret valid for a while; `replaced` after one that revoked it at once
 * (inbound: senders must switch; outbound: idaria signs with it from now on).
 */
export type RevealedSecret = {
  id: string;
  secret: string;
  replaced?: "inbound" | "outbound";
  previousUntil?: string | null;
};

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
  const format = useFormatter();
  const until = secret.previousUntil ? new Date(secret.previousUntil) : null;
  const message =
    until && !Number.isNaN(until.getTime())
      ? t("secret.message_grace", {
          when: format.dateTime(until, {
            dateStyle: "medium",
            timeStyle: "short",
          }),
        })
      : secret.replaced
        ? t(`secret.message_replaced_${secret.replaced}`)
        : t("secret.message");
  return (
    <Pane tone="ok" title={t("secret.title")}>
      <SecretOnce
        value={secret.secret}
        message={message}
        confirmLabel={t("secret.confirm")}
        blockedHint={t("secret.blocked")}
        onConfirm={onConfirm}
      />
    </Pane>
  );
}

/** A menu entry that asks first (level 1) before it runs. */
export type ConfirmEntry = {
  label: ReactNode;
  title: ReactNode;
  body: ReactNode;
  confirmLabel: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  onConfirm: () => Promise<unknown>;
};

/** Plain menu entries without a question. */
export type PlainEntry = {
  label: ReactNode;
  disabled?: boolean;
  onSelect: () => void;
};

/** Opens every confirmation in turn so each entry gets its own `start`. */
function ConfirmChain({
  entries,
  starts,
  render,
}: {
  entries: readonly ConfirmEntry[];
  starts: readonly (() => void)[];
  render: (starts: readonly (() => void)[]) => ReactNode;
}) {
  const [head, ...rest] = entries;
  if (!head) return <>{render(starts)}</>;
  return (
    <ConfirmAction
      level={1}
      tone={head.danger ? "down" : "warn"}
      title={head.title}
      confirmLabel={head.confirmLabel}
      onConfirm={head.onConfirm}
      trigger={({ start }) => (
        <ConfirmChain
          entries={rest}
          starts={[...starts, start]}
          render={render}
        />
      )}
    >
      {head.body}
    </ConfirmAction>
  );
}

export function RowActions({
  enabled,
  busy,
  historyOpen,
  secretOpen,
  plain = [],
  confirms = [],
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
  /** Extra entries after „rotate“, run at once. */
  plain?: readonly PlainEntry[];
  /** Extra entries after „rotate“, each with its own question. */
  confirms?: readonly ConfirmEntry[];
  deleteTitle: ReactNode;
  deleteBody: ReactNode;
  onHistory: () => void;
  onToggle: () => void;
  onRotate: () => void;
  onDelete: () => Promise<unknown>;
}) {
  const t = useTranslations("webhooks");
  const entries: ConfirmEntry[] = [
    ...confirms,
    {
      label: t("action.delete"),
      title: deleteTitle,
      body: deleteBody,
      confirmLabel: t("action.delete"),
      danger: true,
      onConfirm: onDelete,
    },
  ];
  return (
    <div className="flex min-w-0 items-center justify-end gap-6">
      <Button size={32} variant="ghost" onClick={onHistory}>
        {historyOpen ? t("action.hide_history") : t("action.history")}
      </Button>
      <ConfirmChain
        entries={entries}
        starts={[]}
        render={(starts) => (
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
              ...plain.map((entry) => ({
                label: entry.label,
                disabled: entry.disabled ?? busy,
                onSelect: entry.onSelect,
              })),
              ...entries.map((entry, index) => ({
                label: entry.label,
                danger: entry.danger,
                disabled: entry.disabled ?? (!entry.danger && busy),
                onSelect: starts[index] ?? (() => undefined),
              })),
            ]}
          />
        )}
      />
    </div>
  );
}
