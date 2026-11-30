"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Checkbox,
  Code,
  ErrorBlock,
  Hint,
  InlineNotice,
  Pane,
  Radio,
  RadioGroup,
  Row,
  Stack,
  TextLink,
} from "@/components/ui";
import {
  ApiError,
  type EmbeddingDedupThresholdResult,
  type EmbeddingProviderOption,
  type EmbeddingProviderState,
  switchEmbeddingProvider,
} from "@/lib/core/api";

import { DedupThresholdResult, InstallableProviders } from "./embeddings-notes";

const SWITCH_ERRORS: Record<string, string> = {
  "embeddingProvider.confirmation_required": "error.confirmation_required",
  "embeddingProvider.unknown_target": "error.unknown_target",
  "embeddingProvider.already_active": "error.already_active",
  "embeddingProvider.target_unavailable": "error.target_unavailable",
  "embeddingProvider.switch_in_progress": "error.in_progress",
};

export function EmbeddingSwitch({
  state,
  onState,
  onRefresh,
}: {
  state: EmbeddingProviderState;
  onState: (next: EmbeddingProviderState) => void;
  onRefresh: () => Promise<void>;
}) {
  const t = useTranslations("system_embeddings");
  const format = useFormatter();
  const [target, setTarget] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState<unknown>(undefined);
  const [switchedTo, setSwitchedTo] = useState<string | null>(null);
  const [dedup, setDedup] = useState<EmbeddingDedupThresholdResult | null>(
    null,
  );

  const candidates = state.providers.filter((provider) => !provider.active);

  const widthLabel = (provider: EmbeddingProviderOption) => {
    const change = provider.preview?.widthChange ?? null;
    if (change === null) return t("switch.width_unknown");
    if (!change) return t("switch.width_same");
    return t("switch.width_change", {
      from: state.columnDimensions ?? 0,
      to: provider.dimensions ?? 0,
    });
  };

  const run = async () => {
    if (target === null) return;
    setSwitching(true);
    setError(undefined);
    setSwitchedTo(null);
    setDedup(null);
    await switchEmbeddingProvider(target, true)
      .then((result) => {
        onState(result);
        setSwitchedTo(result.switchedTo);
        setDedup(result.dedupThreshold ?? null);
        setTarget(null);
        setConfirmed(false);
        return result;
      })
      .catch(async (cause: unknown) => {
        setError(cause);
        await onRefresh();
      });
    setSwitching(false);
  };

  const errorKey =
    error instanceof ApiError && error.code
      ? SWITCH_ERRORS[error.code]
      : undefined;
  const forbidden = error instanceof ApiError && error.status === 403;

  if (candidates.length === 0) {
    return (
      <Pane title={t("switch.pane")}>
        <Stack gap={8}>
          <span className="text-15 text-ink">{t("switch.none")}</span>
          <Hint>{t("switch.none_hint")}</Hint>
          <TextLink
            href="/capabilities/plugins"
            icon="arrow-right"
            className="self-start"
          >
            {t("state.open_store")}
          </TextLink>
          <InstallableProviders
            providers={state.installableProviders}
            activeProviderId={state.activeProviderId}
          />
        </Stack>
      </Pane>
    );
  }

  return (
    <Pane title={t("switch.pane")} tone="down">
      <Stack>
        <RadioGroup
          aria-label={t("switch.target")}
          value={target ?? ""}
          disabled={switching}
          onChange={(value) => {
            setTarget(value);
            setConfirmed(false);
            setError(undefined);
            setSwitchedTo(null);
          }}
        >
          {candidates.map((provider) => (
            <Radio
              key={provider.pluginId}
              value={provider.pluginId}
              label={provider.label}
              description={
                <>
                  <Code size={12} color="meta">
                    {provider.modelId ?? provider.pluginId}
                  </Code>
                  {" · "}
                  {provider.dimensions === null
                    ? t("value.unknown")
                    : t("value.dimensions", { value: provider.dimensions })}
                  {" · "}
                  {widthLabel(provider)}
                </>
              }
            />
          ))}
        </RadioGroup>
        {target !== null && (
          <>
            <InlineNotice tone="down" title={t("switch.discard_title")}>
              <span className="flex flex-col gap-6">
                <span>
                  {state.storedVectorTotal === null
                    ? t("switch.discard_unknown")
                    : t("switch.discard_count", {
                        count: state.storedVectorTotal,
                        formatted: format.number(state.storedVectorTotal),
                      })}
                </span>
                <span>{t("switch.discard_tenants")}</span>
                <span>{t("switch.discard_cost")}</span>
              </span>
            </InlineNotice>
            <Checkbox
              checked={confirmed}
              disabled={switching}
              label={t("switch.confirm")}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
          </>
        )}
        <Row>
          <Button
            variant="danger"
            loading={switching}
            disabled={target === null || !confirmed}
            onClick={() => void run()}
          >
            {t("switch.action")}
          </Button>
        </Row>
        {Boolean(error) && (
          <ErrorBlock
            error={error}
            what={
              forbidden
                ? t("error.forbidden")
                : errorKey
                  ? t(errorKey)
                  : undefined
            }
          />
        )}
        <InstallableProviders
          providers={state.installableProviders}
          activeProviderId={state.activeProviderId}
        />
        {switchedTo !== null && (
          <InlineNotice
            tone="info"
            title={t("switch.switched", { provider: switchedTo })}
          >
            {t("switch.switched_hint")} <DedupThresholdResult result={dedup} />
          </InlineNotice>
        )}
      </Stack>
    </Pane>
  );
}
