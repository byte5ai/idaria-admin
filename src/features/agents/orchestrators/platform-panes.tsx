"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import {
  Button,
  ErrorBlock,
  Field,
  InlineNotice,
  Pane,
  Select,
  Stack,
  TextInput,
} from "@/components/ui";
import {
  type OperatorAgentDto,
  resolveAgentForChannel,
  type ResolveChannelResponse,
  setInstanceDefaultAgent,
} from "@/lib/core/agents";

const NONE = "__none";

export function StandardPane({
  agents,
  defaultSlug,
  locked,
  run,
}: {
  agents: readonly OperatorAgentDto[];
  defaultSlug: string | null;
  locked: boolean;
  run: (op: () => Promise<unknown>) => Promise<boolean>;
}) {
  const t = useTranslations("orchestrators");

  const options = useMemo(
    () => [
      { value: NONE, label: t("standard.none") },
      ...agents
        .filter((agent) => agent.status === "enabled")
        .map((agent) => ({
          value: agent.slug,
          label: `${agent.slug} · ${agent.name}`,
        })),
    ],
    [agents, t],
  );

  return (
    <Pane title={t("standard.title")} pad={18} gap={12}>
      <Field label={t("standard.label")} hint={t("standard.hint")}>
        <Select
          value={defaultSlug ?? NONE}
          options={options}
          disabled={locked}
          onChange={(value) =>
            void run(() =>
              setInstanceDefaultAgent(value === NONE ? null : value),
            )
          }
        />
      </Field>
    </Pane>
  );
}

function BeamMark() {
  return (
    <svg
      aria-hidden="true"
      width="44"
      height="10"
      viewBox="0 0 44 10"
      className="block shrink-0"
    >
      <defs>
        <linearGradient
          id="routing-beam"
          x1="0"
          y1="0"
          x2="40"
          y2="0"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="var(--ink)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--ink)" />
        </linearGradient>
      </defs>
      <rect x="0" y="4.4" width="40" height="1.2" fill="url(#routing-beam)" />
      <circle cx="40" cy="5" r="2.6" fill="var(--ink)" />
    </svg>
  );
}

export function RoutingTestPane({
  channelTypes,
  locked,
}: {
  channelTypes: readonly string[];
  locked: boolean;
}) {
  const t = useTranslations("orchestrators");
  const [type, setType] = useState("");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ResolveChannelResponse | null>(null);
  const [error, setError] = useState<unknown>(undefined);

  const channelType = type || channelTypes[0] || "";
  const ready = channelType.trim().length > 0 && key.trim().length > 0;

  async function resolve() {
    setBusy(true);
    setError(undefined);
    setResult(null);
    await resolveAgentForChannel(channelType.trim(), key.trim())
      .then((response) => setResult(response))
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  }

  return (
    <Pane
      title={t("routing.title")}
      description={t("routing.description")}
      pad={18}
      gap={12}
    >
      <Stack>
        <div className="flex min-w-0 flex-wrap items-end justify-start gap-10">
          <Field label={t("routing.channel_type")}>
            {channelTypes.length > 0 ? (
              <Select
                className="w-160"
                value={channelType}
                options={channelTypes.map((value) => ({
                  value,
                  label: value,
                }))}
                onChange={setType}
              />
            ) : (
              <TextInput
                mono
                className="w-160"
                maxLength={64}
                value={type}
                onChange={(event) => setType(event.target.value)}
              />
            )}
          </Field>
          <div className="min-w-200 flex-1">
            <Field label={t("routing.channel_key")}>
              <TextInput
                mono
                maxLength={500}
                value={key}
                onChange={(event) => setKey(event.target.value)}
              />
            </Field>
          </div>
          <Button
            onClick={() => void resolve()}
            disabled={!ready || locked}
            loading={busy}
          >
            {t("routing.check")}
          </Button>
        </div>
        {result &&
          (result.matched ? (
            <div className="flex items-center gap-10 rounded-control bg-surface px-12 py-10">
              <BeamMark />
              <span className="text-14 text-ink">{result.matched.slug}</span>
              <span className="text-13 text-meta">
                {t(`routing.via.${result.via}`)}
              </span>
            </div>
          ) : (
            <InlineNotice tone="warn" title={t("routing.no_match")} />
          ))}
        {error !== undefined && <ErrorBlock error={error} />}
      </Stack>
    </Pane>
  );
}
