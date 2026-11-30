"use client";

import { useFormatter, useTranslations } from "next-intl";
import { Fragment, type ReactNode, useState } from "react";

import {
  Button,
  Code,
  ConfirmAction,
  CopyValue,
  EmptyState,
  ErrorBlock,
  Hint,
  Page,
  PageHeader,
  Pane,
  Row,
  SecretOnce,
  Status,
  Switch,
  Table,
  TableScroll,
  TableSkeletonRows,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import {
  type ApiKeyPublicView,
  type CreateApiKeyResult,
  deleteApiKey,
  listApiKeys,
  revokeApiKey,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { rowProps } from "../../privacy/row-props";
import { API_KEYS_PATH } from "../paths";
import { CreateKeyModal } from "./create-key-modal";
import { KeyActivity } from "./key-activity";
import { type KeyStatus, keyStatusOf, shortKeyId } from "./key-text";

type Formatter = ReturnType<typeof useFormatter>;

const STATUS_TONE: Record<KeyStatus, "ok" | "down" | "rest"> = {
  active: "ok",
  revoked: "down",
  expired: "rest",
};

/** `12.09.`; the year only when it is not the current one. */
function dayText(ms: number, now: number, format: Formatter): string {
  const date = new Date(ms);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return format.dateTime(date, {
    day: "2-digit",
    month: "2-digit",
    ...(sameYear ? {} : { year: "2-digit" }),
  });
}

function lastUsedText(
  ms: number,
  now: number,
  t: ReturnType<typeof useTranslations>,
  format: Formatter,
): string {
  const minutes = Math.floor((now - ms) / 60_000);
  if (minutes < 0 || minutes >= 24 * 60) return dayText(ms, now, format);
  if (minutes < 60) return t("key.minutes_ago", { count: minutes });
  return t("key.hours_ago", { count: Math.floor(minutes / 60) });
}

function KeyActions({
  status,
  label,
  onRevoke,
  onDelete,
}: {
  status: KeyStatus;
  label: string;
  onRevoke: () => Promise<unknown>;
  onDelete: () => Promise<unknown>;
}) {
  const t = useTranslations("api_keys");
  const revoke = status === "active";
  return (
    <ConfirmAction
      level={1}
      tone="down"
      title={t(revoke ? "revoke.title" : "remove.title", { label })}
      confirmLabel={t(revoke ? "revoke.confirm" : "remove.confirm")}
      onConfirm={revoke ? onRevoke : onDelete}
      trigger={({ start, busy }) => (
        <Button
          size={32}
          variant="danger"
          loading={busy}
          onClick={(event) => {
            event.stopPropagation();
            start();
          }}
        >
          {revoke ? t("button.revoke") : t("button.delete")}
        </Button>
      )}
    >
      <span className="text-14 leading-[1.5] text-text">
        {t(revoke ? "revoke.text" : "remove.text")}
      </span>
    </ConfirmAction>
  );
}

function KeyRow({
  apiKey,
  now,
  selected,
  detail,
  onSelect,
  onRevoke,
  onDelete,
}: {
  apiKey: ApiKeyPublicView;
  now: number;
  selected: boolean;
  detail: ReactNode;
  onSelect: () => void;
  onRevoke: () => Promise<unknown>;
  onDelete: () => Promise<unknown>;
}) {
  const t = useTranslations("api_keys");
  const format = useFormatter();
  const status = keyStatusOf(apiKey, now);
  const label = apiKey.label || t("key.unlabeled");
  const sub = [
    apiKey.createdBy?.email ?? t("key.unknown_creator"),
    new Date(apiKey.createdAt).toDateString() === new Date(now).toDateString()
      ? t("key.today")
      : dayText(apiKey.createdAt, now, format),
    apiKey.expiresAt !== undefined &&
      t(status === "expired" ? "key.expired" : "key.expires", {
        date: dayText(apiKey.expiresAt, now, format),
      }),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Tr
      selected={selected}
      detail={detail}
      muted={status !== "active"}
      {...rowProps(onSelect)}
    >
      <Td strong>
        {label}
        <br />
        <span className="text-13 leading-[1.45] text-meta">{sub}</span>
      </Td>
      <Td>
        <Status tone={STATUS_TONE[status]}>{t(`status.${status}`)}</Status>
      </Td>
      <Td>
        {apiKey.scopes.map((scope, index) => (
          <Fragment key={scope}>
            {index > 0 && " "}
            <Code size={12} color="text">
              {scope}
            </Code>
          </Fragment>
        ))}
      </Td>
      <Td onClick={(event) => event.stopPropagation()}>
        <CopyValue
          value={apiKey.id}
          label={t("table.copy_id")}
          display={shortKeyId(apiKey.id)}
        />
      </Td>
      <Td>{t("table.rate_value", { value: apiKey.rateLimitPerMinute })}</Td>
      <Td>
        {apiKey.lastUsedAt !== undefined ? (
          <Code color="text">
            {lastUsedText(apiKey.lastUsedAt, now, t, format)}
          </Code>
        ) : (
          <Hint>{t("key.never_used")}</Hint>
        )}
      </Td>
      <Td onClick={(event) => event.stopPropagation()}>
        <KeyActions
          status={status}
          label={label}
          onRevoke={onRevoke}
          onDelete={onDelete}
        />
      </Td>
    </Tr>
  );
}

export function ApiKeysScreen() {
  const t = useTranslations("api_keys");
  const keys = useResource(() =>
    listApiKeys().then((result) => ({ ...result, now: Date.now() })),
  );
  const [creating, setCreating] = useState(false);
  const [revealed, setRevealed] = useState<{
    id: string;
    label?: string;
    token: string;
  } | null>(null);
  const [showInactive, setShowInactive] = useState(false);
  const [revokedHere, setRevokedHere] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const list = keys.data?.keys;
  const now = keys.data?.now ?? 0;
  const inactiveCount =
    list?.filter((key) => keyStatusOf(key, now) !== "active").length ?? 0;
  const visible =
    list?.filter(
      (key) =>
        showInactive ||
        revokedHere.has(key.id) ||
        keyStatusOf(key, now) === "active",
    ) ?? [];
  const situation =
    list && keys.error == null
      ? {
          context: t("situation.count", {
            count: list.length - inactiveCount,
          }),
          attention: revealed ? t("situation.new_key") : undefined,
        }
      : undefined;

  const created = (result: CreateApiKeyResult) => {
    setCreating(false);
    setRevealed({
      id: result.key.id,
      ...(result.key.label ? { label: result.key.label } : {}),
      token: result.token,
    });
    // The count stands next to „the new key“ and must not lag behind it.
    keys.mutate((current) => ({
      now: Date.now(),
      keys: [...(current?.keys ?? []), result.key],
    }));
    void keys.reload();
  };

  /** A failed row action resyncs the list and stays in the dialog. */
  const guarded = (action: Promise<unknown>) =>
    action.catch(async (error: unknown) => {
      await keys.reload();
      throw error;
    });

  const revoke = (id: string) =>
    guarded(
      revokeApiKey(id).then(({ key }) => {
        setRevokedHere((current) => new Set(current).add(id));
        // A revoked key's token is worthless; showing it on invites a copy.
        setRevealed((current) => (current?.id === id ? null : current));
        keys.mutate((current) => ({
          now: Date.now(),
          keys: (current?.keys ?? []).map((entry) =>
            entry.id === id ? { ...entry, ...key } : entry,
          ),
        }));
        return key;
      }),
    );

  const remove = (id: string) =>
    guarded(
      deleteApiKey(id).then(() => {
        setSelectedId((current) => (current === id ? null : current));
        setRevealed((current) => (current?.id === id ? null : current));
        keys.mutate((current) => ({
          now: Date.now(),
          keys: (current?.keys ?? []).filter((entry) => entry.id !== id),
        }));
        return undefined;
      }),
    );

  return (
    <Page>
      <PageHeader
        title={t("page.title")}
        situation={situation}
        breadcrumbs={[
          { label: t("page.section") },
          { label: t("page.crumb"), href: API_KEYS_PATH },
        ]}
        description={t("page.description")}
        actions={
          <Button
            variant="primary"
            icon="plus"
            disabled={revealed !== null}
            onClick={() => setCreating(true)}
          >
            {t("button.create")}
          </Button>
        }
      />
      {revealed && (
        <Pane
          tone="ok"
          pad={16}
          title={
            revealed.label
              ? t("secret.title", { label: revealed.label })
              : t("secret.title_unlabeled")
          }
        >
          <SecretOnce
            compact
            value={revealed.token}
            message={t("secret.message")}
            confirmLabel={t("button.copied")}
            blockedHint={t("secret.blocked")}
            onConfirm={() => setRevealed(null)}
          />
        </Pane>
      )}
      {keys.error != null && !list ? (
        <ErrorBlock
          title={t("error.list")}
          error={keys.error}
          onRetry={() => void keys.reload()}
        />
      ) : (
        <>
          {inactiveCount > 0 && (
            <Row gap={8}>
              <Switch
                checked={showInactive}
                label={t("filter.show_inactive", { count: inactiveCount })}
                onChange={setShowInactive}
              />
            </Row>
          )}
          {list && visible.length === 0 ? (
            <EmptyState
              message={
                list.length === 0 ? t("empty.message") : t("empty.inactive")
              }
            />
          ) : (
            <Pane flush>
              <TableScroll>
                <Table rowHeight={52} className="min-w-860">
                  <thead>
                    <tr>
                      <Th>{t("table.key")}</Th>
                      <Th className="w-90">{t("table.status")}</Th>
                      <Th className="w-200">{t("table.scopes")}</Th>
                      <Th className="w-130">{t("table.id")}</Th>
                      <Th className="w-80">{t("table.rate")}</Th>
                      <Th className="w-140">{t("table.last_used")}</Th>
                      <Th className="w-120" />
                    </tr>
                  </thead>
                  <tbody>
                    {!list && <TableSkeletonRows rows={3} columns={7} />}
                    {visible.map((key) => (
                      <KeyRow
                        key={key.id}
                        apiKey={key}
                        now={now}
                        selected={key.id === selectedId}
                        detail={
                          key.id === selectedId ? (
                            <KeyActivity
                              key={key.id}
                              id={key.id}
                              label={key.label || t("key.unlabeled")}
                            />
                          ) : undefined
                        }
                        onSelect={() =>
                          setSelectedId((current) =>
                            current === key.id ? null : key.id,
                          )
                        }
                        onRevoke={() => revoke(key.id)}
                        onDelete={() => remove(key.id)}
                      />
                    ))}
                  </tbody>
                </Table>
              </TableScroll>
            </Pane>
          )}
        </>
      )}
      {creating && (
        <CreateKeyModal
          onClose={() => setCreating(false)}
          onCreated={created}
        />
      )}
    </Page>
  );
}
