"use client";

import { useTranslations } from "next-intl";

import {
  ErrorBlock,
  Hint,
  InlineNotice,
  Pane,
  Skeleton,
  Stack,
} from "@/components/ui";
import {
  ApiError,
  type ConductorWebhookPosture,
  getWebhookPosture,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

/** Same answer as the route gives without Conductor wiring. */
const NOT_CONFIGURED: ConductorWebhookPosture = {
  configured: false,
  inboundEnabled: false,
};

/**
 * No Postgres means the Conductor router is not mounted and the posture path is
 * a 404: that is the honest answer "no webhook surface here", not a failure.
 */
async function loadPosture(): Promise<ConductorWebhookPosture> {
  return getWebhookPosture()
    .then((result) => result.posture)
    .catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 404) {
        return NOT_CONFIGURED;
      }
      throw error;
    });
}

/**
 * First element of the page. With inbound off every endpoint below is inert and
 * senders still see success, so this says so loudly; with inbound on it names
 * the hardening windows in force.
 */
export function WebhookPosture() {
  const t = useTranslations("webhooks");
  const posture = useResource(loadPosture, []);
  if (posture.error !== undefined && posture.data === undefined) {
    return (
      <ErrorBlock
        what={t("posture.error")}
        error={posture.error}
        onRetry={() => void posture.reload()}
      />
    );
  }
  const state = posture.data;
  if (state === undefined) return <Skeleton height={64} />;
  if (!state.inboundEnabled) {
    return (
      <InlineNotice tone="down" title={t("posture.inbound_off")}>
        {state.configured
          ? t("posture.inbound_off_detail")
          : t("posture.not_configured_detail")}
      </InlineNotice>
    );
  }
  const facts = [
    t("posture.fact_timestamp", {
      seconds: state.timestampToleranceSeconds ?? 0,
      mode: t(
        state.requireTimestamp === true
          ? "posture.timestamp_required"
          : "posture.timestamp_optional",
      ),
    }),
    t("posture.fact_grace", { seconds: state.secretGraceSeconds ?? 0 }),
    t("posture.fact_retention", {
      payloadDays: state.payloadRetentionDays ?? 0,
      deliveryDays: state.deliveryRetentionDays ?? 0,
    }),
    t("posture.fact_rate_limit", {
      perMinute: state.maxInboundDeliveriesPerMinute ?? 0,
    }),
  ];
  return (
    <Pane tone="ok" title={t("posture.inbound_on")} pad={16}>
      <Stack gap={4}>
        {facts.map((fact) => (
          <Hint key={fact}>{fact}</Hint>
        ))}
      </Stack>
    </Pane>
  );
}
