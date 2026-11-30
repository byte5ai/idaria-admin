"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Checkbox,
  Code,
  Field,
  Hint,
  Pane,
  Row,
  SectionHeader,
  Select,
  Skeleton,
  Stack,
  Status,
  type StatusTone,
  Table,
  TableScroll,
  Td,
  TextInput,
  Th,
  Tr,
} from "@/components/ui";
import {
  type ConductorWebhookOutboundDelivery,
  createWebhookSubscription,
  deleteWebhookSubscription,
  listWebhookSubscriptionDeliveries,
  listWebhookSubscriptions,
  rotateWebhookSubscriptionSecret,
  setWebhookSubscriptionEnabled,
  setWebhookSubscriptionIncludeContext,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { apiCode } from "./api";
import {
  EnabledStatus,
  type RevealedSecret,
  RowActions,
  SecretPane,
  WebhookFailure,
} from "./webhook-shared";

const DELIVERY_TONE: Record<
  ConductorWebhookOutboundDelivery["status"],
  StatusTone
> = {
  pending: "neutral",
  delivered: "ok",
  failed: "warn",
  exhausted: "down",
};

function Deliveries({ id }: { id: string }) {
  const t = useTranslations("webhooks");
  const format = useFormatter();
  const deliveries = useResource(
    () => listWebhookSubscriptionDeliveries(id),
    [id],
  );
  const time = (iso: string) =>
    format.dateTime(new Date(iso), {
      dateStyle: "medium",
      timeStyle: "short",
    });
  if (deliveries.error !== undefined) {
    return <WebhookFailure error={deliveries.error} />;
  }
  if (deliveries.data === undefined) return <Skeleton height={80} />;
  if (deliveries.data.deliveries.length === 0) {
    return <Hint>{t("outbound.no_deliveries")}</Hint>;
  }
  return (
    <TableScroll>
      <Table rowHeight={44}>
        <thead>
          <tr>
            <Th>{t("col.status")}</Th>
            <Th>{t("outbound.col_attempts")}</Th>
            <Th>{t("outbound.col_last_error")}</Th>
            <Th>{t("outbound.col_next")}</Th>
            <Th>{t("outbound.col_created")}</Th>
          </tr>
        </thead>
        <tbody>
          {deliveries.data.deliveries.map((delivery) => (
            <tr key={delivery.id}>
              <Td strong>
                <Status tone={DELIVERY_TONE[delivery.status]}>
                  {t(`outbound.status_${delivery.status}`)}
                </Status>
              </Td>
              <Td>{delivery.attempts}</Td>
              <Td>{delivery.lastError ?? "–"}</Td>
              <Td>
                {delivery.status === "pending"
                  ? time(delivery.nextAttemptAt)
                  : "–"}
              </Td>
              <Td>{time(delivery.createdAt)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </TableScroll>
  );
}

export function SubscriptionsSection() {
  const t = useTranslations("webhooks");
  const subscriptions = useResource(() => listWebhookSubscriptions(), []);
  const [url, setUrl] = useState("");
  const [event, setEvent] = useState("run.completed");
  const [description, setDescription] = useState("");
  const [includeContext, setIncludeContext] = useState(false);
  const [creating, setCreating] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [secret, setSecret] = useState<RevealedSecret | null>(null);
  const [createFailure, setCreateFailure] = useState<unknown>(undefined);
  const [actionFailure, setActionFailure] = useState<unknown>(undefined);

  const urlForbidden =
    apiCode(createFailure) === "conductor.webhook_url_forbidden";

  const create = async () => {
    setCreating(true);
    setCreateFailure(undefined);
    await createWebhookSubscription({
      url: url.trim(),
      event,
      ...(description.trim() ? { description: description.trim() } : {}),
      includeContext,
    })
      .then((result) => {
        setUrl("");
        setDescription("");
        setIncludeContext(false);
        setSecret({ id: result.subscription.id, secret: result.secret });
        void subscriptions.reload();
        return result;
      })
      .catch((error: unknown) => setCreateFailure(error));
    setCreating(false);
  };

  const act = async (id: string, action: () => Promise<unknown>) => {
    setPending(id);
    setActionFailure(undefined);
    await action().catch((error: unknown) => setActionFailure(error));
    setPending(null);
  };

  const list = subscriptions.data?.subscriptions ?? [];

  return (
    <Stack gap={16}>
      <SectionHeader
        title={t("outbound.title")}
        description={t("outbound.description")}
      />
      <Pane title={t("outbound.create_title")}>
        <Stack>
          <Row gap={12} align="end">
            <Field
              label={t("outbound.url")}
              required
              error={urlForbidden ? t("error.url_forbidden") : undefined}
            >
              <TextInput
                mono
                className="w-300"
                invalid={urlForbidden}
                placeholder="https://example.com/hook"
                value={url}
                onChange={(input) => {
                  setUrl(input.target.value);
                  if (urlForbidden) setCreateFailure(undefined);
                }}
              />
            </Field>
            <Field label={t("outbound.event")}>
              <Select
                className="w-180"
                value={event}
                onChange={setEvent}
                options={["run.completed", "run.failed"].map((value) => ({
                  value,
                  label: value,
                  mono: true,
                }))}
              />
            </Field>
            <Field
              label={t("field.description")}
              qualifier={t("field.optional")}
            >
              <TextInput
                className="w-220"
                value={description}
                onChange={(input) => setDescription(input.target.value)}
              />
            </Field>
            <Button
              variant="primary"
              loading={creating}
              disabled={!url.trim() || creating || secret !== null}
              onClick={() => void create()}
            >
              {t("outbound.create")}
            </Button>
          </Row>
          <Checkbox
            label={t("outbound.include_context")}
            description={t("outbound.include_context_hint")}
            checked={includeContext}
            onChange={(input) => setIncludeContext(input.target.checked)}
          />
          {createFailure !== undefined && !urlForbidden && (
            <WebhookFailure error={createFailure} />
          )}
        </Stack>
      </Pane>
      {secret && (
        <SecretPane secret={secret} onConfirm={() => setSecret(null)} />
      )}
      {actionFailure !== undefined && <WebhookFailure error={actionFailure} />}
      {subscriptions.error !== undefined && subscriptions.data === undefined ? (
        <WebhookFailure error={subscriptions.error} />
      ) : subscriptions.data === undefined ? (
        <Skeleton height={120} />
      ) : list.length === 0 ? (
        <Hint>{t("outbound.empty")}</Hint>
      ) : (
        <Pane flush>
          <TableScroll>
            <Table rowHeight={52}>
              <thead>
                <tr>
                  <Th className="w-170">{t("outbound.col_event")}</Th>
                  <Th className="w-120">{t("col.status")}</Th>
                  <Th>{t("outbound.url")}</Th>
                  <Th className="w-200" />
                </tr>
              </thead>
              <tbody>
                {list.map((subscription) => {
                  const { id } = subscription;
                  return (
                    <Tr
                      key={id}
                      detail={
                        expanded === id ? <Deliveries id={id} /> : undefined
                      }
                    >
                      <Td strong>
                        <Code size={13}>{subscription.event}</Code>
                      </Td>
                      <Td>
                        <div className="flex flex-col gap-2">
                          <EnabledStatus enabled={subscription.enabled} />
                          {subscription.includeContext ? (
                            <Status tone="warn">
                              {t("outbound.scope_with_context")}
                            </Status>
                          ) : (
                            <Status tone="rest">
                              {t("outbound.scope_basic")}
                            </Status>
                          )}
                        </div>
                      </Td>
                      <Td>
                        <div className="flex flex-col gap-2">
                          <Code size={13} color="text">
                            {subscription.url}
                          </Code>
                          {subscription.description && (
                            <Hint>{subscription.description}</Hint>
                          )}
                        </div>
                      </Td>
                      <Td>
                        <RowActions
                          enabled={subscription.enabled}
                          busy={pending === id}
                          historyOpen={expanded === id}
                          secretOpen={secret !== null}
                          deleteTitle={t("outbound.delete_title", {
                            event: subscription.event,
                          })}
                          deleteBody={t("outbound.delete_body")}
                          onHistory={() =>
                            setExpanded(expanded === id ? null : id)
                          }
                          onToggle={() =>
                            void act(id, () =>
                              setWebhookSubscriptionEnabled(
                                id,
                                !subscription.enabled,
                              ).then(() => subscriptions.reload()),
                            )
                          }
                          plain={
                            subscription.includeContext
                              ? [
                                  {
                                    label: t("outbound.exclude_context"),
                                    onSelect: () =>
                                      void act(id, () =>
                                        setWebhookSubscriptionIncludeContext(
                                          id,
                                          false,
                                        ).then(() => subscriptions.reload()),
                                      ),
                                  },
                                ]
                              : []
                          }
                          confirms={
                            subscription.includeContext
                              ? []
                              : [
                                  {
                                    label: t("outbound.include_context_action"),
                                    title: t("outbound.include_context_title", {
                                      event: subscription.event,
                                    }),
                                    body: t("outbound.include_context_confirm"),
                                    confirmLabel: t(
                                      "outbound.include_context_action",
                                    ),
                                    disabled: pending === id,
                                    onConfirm: () =>
                                      setWebhookSubscriptionIncludeContext(
                                        id,
                                        true,
                                      ).then(() => subscriptions.reload()),
                                  },
                                ]
                          }
                          onRotate={() =>
                            void act(id, () =>
                              rotateWebhookSubscriptionSecret(id).then(
                                (result) =>
                                  setSecret({
                                    id,
                                    secret: result.secret,
                                    replaced: "outbound",
                                  }),
                              ),
                            )
                          }
                          onDelete={() =>
                            deleteWebhookSubscription(id).then(() =>
                              subscriptions.reload(),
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
      )}
    </Stack>
  );
}
