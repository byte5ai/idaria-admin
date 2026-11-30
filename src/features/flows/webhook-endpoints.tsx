"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  CopyValue,
  Field,
  Hint,
  Pane,
  Row,
  SectionHeader,
  Skeleton,
  Stack,
  Table,
  TableScroll,
  Td,
  TextInput,
  Th,
  Tr,
  useNow,
} from "@/components/ui";
import {
  type ConductorWebhookEndpoint,
  type ConductorWebhookInboundDelivery,
  createWebhookEndpoint,
  deleteWebhookEndpoint,
  listWebhookEndpointDeliveries,
  listWebhookEndpoints,
  rotateWebhookEndpointSecret,
  setWebhookEndpointEnabled,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { isInGraceWindow } from "./webhook-lib";
import {
  EnabledStatus,
  type RevealedSecret,
  RowActions,
  SecretPane,
  WebhookFailure,
} from "./webhook-shared";

function Deliveries({ endpointId }: { endpointId: string }) {
  const t = useTranslations("webhooks");
  const format = useFormatter();
  const deliveries = useResource(
    () => listWebhookEndpointDeliveries(endpointId),
    [endpointId],
  );
  if (deliveries.error !== undefined) {
    return <WebhookFailure error={deliveries.error} />;
  }
  if (deliveries.data === undefined) return <Skeleton height={80} />;
  if (deliveries.data.deliveries.length === 0) {
    return <Hint>{t("inbound.no_deliveries")}</Hint>;
  }
  return (
    <TableScroll>
      <Table rowHeight={44}>
        <thead>
          <tr>
            <Th>{t("inbound.col_delivery")}</Th>
            <Th>{t("inbound.col_outcome")}</Th>
            <Th>{t("inbound.col_received")}</Th>
          </tr>
        </thead>
        <tbody>
          {deliveries.data.deliveries.map(
            (delivery: ConductorWebhookInboundDelivery) => (
              <tr key={delivery.deliveryId}>
                <Td strong>
                  <Code size={13} color="text">
                    {delivery.deliveryId}
                  </Code>
                </Td>
                <Td>
                  {t.has(`inbound.outcome_${delivery.outcome}`)
                    ? t(`inbound.outcome_${delivery.outcome}`)
                    : delivery.outcome}
                </Td>
                <Td>
                  {format.dateTime(new Date(delivery.receivedAt), {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </Td>
              </tr>
            ),
          )}
        </tbody>
      </Table>
    </TableScroll>
  );
}

export function EndpointsSection() {
  const t = useTranslations("webhooks");
  const format = useFormatter();
  const now = useNow(30_000);
  const endpoints = useResource(() => listWebhookEndpoints(), []);
  const [eventId, setEventId] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [secret, setSecret] = useState<RevealedSecret | null>(null);
  const [createFailure, setCreateFailure] = useState<unknown>(undefined);
  const [actionFailure, setActionFailure] = useState<unknown>(undefined);

  const create = async () => {
    setCreating(true);
    setCreateFailure(undefined);
    await createWebhookEndpoint({
      eventId: eventId.trim(),
      ...(description.trim() ? { description: description.trim() } : {}),
    })
      .then((result) => {
        setEventId("");
        setDescription("");
        setSecret({ id: result.endpoint.endpointId, secret: result.secret });
        void endpoints.reload();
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

  const inboundUrl = (endpoint: ConductorWebhookEndpoint) =>
    endpoint.inboundUrl ?? `/api/hooks/${endpoint.endpointId}`;

  const list = endpoints.data?.endpoints ?? [];

  return (
    <Stack gap={16}>
      <SectionHeader
        title={t("inbound.title")}
        description={t("inbound.description")}
      />
      <Pane title={t("inbound.create_title")}>
        <Stack>
          <Row gap={12} align="end">
            <Field label={t("inbound.event")} required>
              <TextInput
                mono
                className="w-260"
                placeholder="orders.created"
                value={eventId}
                onChange={(event) => setEventId(event.target.value)}
              />
            </Field>
            <Field
              label={t("field.description")}
              qualifier={t("field.optional")}
            >
              <TextInput
                className="w-300"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </Field>
            <Button
              variant="primary"
              loading={creating}
              disabled={!eventId.trim() || creating || secret !== null}
              onClick={() => void create()}
            >
              {t("inbound.create")}
            </Button>
          </Row>
          {createFailure !== undefined && (
            <WebhookFailure error={createFailure} />
          )}
        </Stack>
      </Pane>
      {secret && (
        <SecretPane secret={secret} onConfirm={() => setSecret(null)} />
      )}
      {actionFailure !== undefined && <WebhookFailure error={actionFailure} />}
      {endpoints.error !== undefined && endpoints.data === undefined ? (
        <WebhookFailure error={endpoints.error} />
      ) : endpoints.data === undefined ? (
        <Skeleton height={120} />
      ) : list.length === 0 ? (
        <Hint>{t("inbound.empty")}</Hint>
      ) : (
        <Pane flush>
          <TableScroll>
            <Table rowHeight={52}>
              <thead>
                <tr>
                  <Th>{t("inbound.col_event")}</Th>
                  <Th className="w-120">{t("col.status")}</Th>
                  <Th>{t("inbound.col_url")}</Th>
                  <Th className="w-200" />
                </tr>
              </thead>
              <tbody>
                {list.map((endpoint) => {
                  const id = endpoint.endpointId;
                  return (
                    <Tr
                      key={id}
                      detail={
                        expanded === id ? (
                          <Deliveries endpointId={id} />
                        ) : undefined
                      }
                    >
                      <Td strong>
                        <div className="flex flex-col gap-2">
                          <Code size={13}>{endpoint.eventId}</Code>
                          {endpoint.description && (
                            <Hint>{endpoint.description}</Hint>
                          )}
                          {isInGraceWindow(endpoint, now) && (
                            <Hint>
                              {t("inbound.previous_secret_until", {
                                when: format.dateTime(
                                  new Date(endpoint.secretPreviousUntil ?? ""),
                                  { dateStyle: "medium", timeStyle: "short" },
                                ),
                              })}
                            </Hint>
                          )}
                        </div>
                      </Td>
                      <Td>
                        <EnabledStatus enabled={endpoint.enabled} />
                      </Td>
                      <Td>
                        <CopyValue
                          value={inboundUrl(endpoint)}
                          label={t("inbound.copy_url")}
                        />
                      </Td>
                      <Td>
                        <RowActions
                          enabled={endpoint.enabled}
                          busy={pending === id}
                          historyOpen={expanded === id}
                          secretOpen={secret !== null}
                          deleteTitle={t("inbound.delete_title", {
                            event: endpoint.eventId,
                          })}
                          deleteBody={t("inbound.delete_body")}
                          onHistory={() =>
                            setExpanded(expanded === id ? null : id)
                          }
                          onToggle={() =>
                            void act(id, () =>
                              setWebhookEndpointEnabled(
                                id,
                                !endpoint.enabled,
                              ).then(() => endpoints.reload()),
                            )
                          }
                          confirms={[
                            {
                              label: t("action.rotate_now"),
                              title: t("inbound.rotate_now_title", {
                                event: endpoint.eventId,
                              }),
                              body: t("inbound.rotate_now_body"),
                              confirmLabel: t("action.rotate_now"),
                              disabled: pending === id || secret !== null,
                              onConfirm: () =>
                                rotateWebhookEndpointSecret(id, {
                                  immediate: true,
                                }).then((result) =>
                                  setSecret({
                                    id,
                                    secret: result.secret,
                                    replaced: "inbound",
                                  }),
                                ),
                            },
                          ]}
                          onRotate={() =>
                            void act(id, () =>
                              rotateWebhookEndpointSecret(id).then((result) =>
                                setSecret({
                                  id,
                                  secret: result.secret,
                                  replaced: "inbound",
                                  previousUntil:
                                    result.previousSecretValidUntil,
                                }),
                              ),
                            )
                          }
                          onDelete={() =>
                            deleteWebhookEndpoint(id).then(() =>
                              endpoints.reload(),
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
