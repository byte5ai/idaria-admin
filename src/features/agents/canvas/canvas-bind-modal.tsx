"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ErrorBlock,
  Field,
  Hint,
  InlineNotice,
  Modal,
  Select,
  Stack,
  TextInput,
} from "@/components/ui";
import type { OperatorAgentDto } from "@/lib/core/agents";
import type { ChannelsListDto } from "@/lib/core/channels";
import { useHasCapability } from "@/lib/operator-capabilities-context";

import { channelTypeLabel } from "../shared/agent-format";
import {
  bindingInput,
  CHANNEL_KEY_MAX,
  CHANNEL_TYPE_MAX,
  conversationChoices,
  OTHER_KEY,
  type PickedConversation,
  TEAMS_CHANNEL_TYPE,
  withPickedConversations,
} from "./canvas-dialogs";
import { CanvasTeamsSearch } from "./canvas-teams-search";

export type BindPrefill = {
  channelType?: string;
  channelKey?: string;
  agentSlug?: string;
};

/**
 * Binds a conversation to an orchestrator without drawing: also one the
 * channel has not reported yet, by its key.
 */
export function CanvasBindModal({
  channels,
  channelTypes,
  agents,
  prefill,
  fixedAgent = false,
  typeLabel = channelTypeLabel,
  errorText,
  onSubmit,
  onClose,
}: {
  channels: ChannelsListDto | undefined;
  channelTypes: readonly string[];
  /** Agents a binding can name. */
  agents: readonly OperatorAgentDto[];
  prefill: BindPrefill;
  /** Opened from the agent's page: the prefilled agent is not a choice. */
  fixedAgent?: boolean;
  typeLabel?: (type: string) => string;
  errorText: (cause: unknown) => string;
  /** Rejects with the cause when the write fails. */
  onSubmit: (
    channelType: string,
    channelKey: string,
    agentSlug: string,
  ) => Promise<void>;
  onClose: () => void;
}) {
  const t = useTranslations("agent_canvas");
  const tGlobal = useTranslations("global");
  const [channelType, setChannelType] = useState(
    prefill.channelType ?? channelTypes[0] ?? "",
  );
  const [conversation, setConversation] = useState(prefill.channelKey ?? "");
  const [otherKey, setOtherKey] = useState("");
  const [picked, setPicked] = useState<readonly PickedConversation[]>([]);
  const [agentSlug, setAgentSlug] = useState(prefill.agentSlug ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reported = conversationChoices(channels, channelType);
  const choices = withPickedConversations(
    reported,
    picked,
    channels,
    channelType,
  );
  // The directory is the tenant's; the route only needs an agent that exists.
  // The connector runs the search; without it there is nothing to offer.
  const connector = useHasCapability("teamsProvisioner");
  const searchSlug =
    connector && channelType === TEAMS_CHANNEL_TYPE
      ? agents[0]?.slug
      : undefined;
  const typed = choices.length === 0 || conversation === OTHER_KEY;
  const input = bindingInput({
    channelType,
    conversation: choices.length === 0 ? OTHER_KEY : conversation,
    otherKey,
    agentSlug,
  });
  // Known before an orchestrator is chosen: the hint under the field needs it.
  const current = choices.find((choice) => choice.key === conversation);
  const rebinds =
    current?.boundSlug != null && current.boundSlug !== input?.agentSlug;

  function pick(chat: PickedConversation) {
    setPicked((before) => [...before, chat]);
    setConversation(chat.key);
  }

  async function submit() {
    if (!input) return;
    setBusy(true);
    setError(null);
    await onSubmit(input.channelType, input.channelKey, input.agentSlug).catch(
      (cause: unknown) => setError(errorText(cause)),
    );
    setBusy(false);
  }

  return (
    <Modal
      open
      width={520}
      onClose={busy ? undefined : onClose}
      title={t("bind.title")}
      description={fixedAgent ? undefined : t("bind.description")}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {tGlobal("button.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={!input}
            loading={busy}
            onClick={() => void submit()}
          >
            {t("bind.submit")}
          </Button>
        </>
      }
    >
      <Stack gap={16}>
        <Field label={t("bind.channel")} required>
          {channelTypes.length > 0 ? (
            <Select
              value={channelType}
              disabled={busy}
              options={channelTypes.map((value) => ({
                value,
                label: typeLabel(value),
                description: fixedAgent ? undefined : value,
              }))}
              onChange={(next) => {
                setChannelType(next);
                setConversation("");
                setOtherKey("");
                setPicked([]);
              }}
            />
          ) : (
            <TextInput
              mono
              value={channelType}
              maxLength={CHANNEL_TYPE_MAX}
              disabled={busy}
              onChange={(event) => setChannelType(event.target.value)}
            />
          )}
        </Field>
        {choices.length > 0 && (
          <Field label={t("bind.conversation")} required>
            <Select
              searchable
              value={conversation}
              disabled={busy}
              placeholder={t("bind.conversation_placeholder")}
              options={[
                ...choices.map((choice) => ({
                  value: choice.key,
                  label: choice.label,
                  text: choice.label,
                  description: choice.boundName
                    ? t("bind.bound_to", { agent: choice.boundName })
                    : choice.source === "reported"
                      ? t("bind.unbound")
                      : t(`teams_search.source.${choice.source}`),
                })),
                {
                  value: OTHER_KEY,
                  label: t("bind.other"),
                  text: t("bind.other"),
                  description: t("bind.other_hint"),
                },
              ]}
              onChange={setConversation}
            />
            {current?.source === "found" && (
              <Hint>{t("teams_search.takes_effect")}</Hint>
            )}
          </Field>
        )}
        {searchSlug && (
          <CanvasTeamsSearch
            slug={searchSlug}
            reportedKeys={choices.map((choice) => choice.key)}
            disabled={busy}
            onPick={pick}
          />
        )}
        {typed && (
          <Field
            label={t("bind.key")}
            required
            hint={t(
              choices.length === 0 ? "bind.key_hint_empty" : "bind.key_hint",
            )}
          >
            <TextInput
              mono
              value={otherKey}
              maxLength={CHANNEL_KEY_MAX}
              disabled={busy}
              onChange={(event) => setOtherKey(event.target.value)}
            />
          </Field>
        )}
        {!fixedAgent && (
          <Field label={t("node.agent")} required>
            <Select
              searchable
              value={agentSlug}
              disabled={busy}
              placeholder={
                agents.length === 0
                  ? t("dialog.agent_none")
                  : t("dialog.agent_placeholder")
              }
              options={agents.map((agent) => ({
                value: agent.slug,
                label: agent.name,
                text: agent.name,
                description:
                  agent.status === "enabled"
                    ? agent.slug
                    : `${agent.slug} · ${t("node.disabled")}`,
              }))}
              onChange={setAgentSlug}
            />
          </Field>
        )}
        {/* Only Teams reports a room's members to the kernel (ADR 0389). */}
        {channelType === TEAMS_CHANNEL_TYPE && (
          <Hint>{t("bind.room_access_hint")}</Hint>
        )}
        {rebinds && current?.boundName && (
          <InlineNotice
            tone="info"
            title={t("bind.rebind_title", { agent: current.boundName })}
          >
            {t("bind.rebind_body")}
          </InlineNotice>
        )}
        {error && <ErrorBlock what={error} />}
      </Stack>
    </Modal>
  );
}
