"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ErrorBlock,
  Hint,
  Mono,
  Pane,
  Row,
  Select,
  Skeleton,
  Stack,
  Status,
  Switch,
  Table,
  TableScroll,
  Td,
  Th,
} from "@/components/ui";
import { getAgentChannelIdentities } from "@/lib/core/agent-channel-identities";
import {
  getAgentPeerChannels,
  type PeerChatCandidateDto,
  removeAgentPeerChannel,
  setAgentAgentToAgent,
  setAgentPeerChannel,
} from "@/lib/core/agents";
import { useHasCapability } from "@/lib/operator-capabilities-context";
import { useResource } from "@/lib/use-resource";

import { useErrorText } from "../shared/use-error-text";
import { isRevisionConflict } from "./agent-errors";
import { ConsultationPane } from "./consultation-pane";
import type { DetailTab } from "./detail-tabs";
import {
  RevisionConflictNotice,
  useAgentErrorText,
} from "./use-agent-error-text";

function candidateLabel(candidate: PeerChatCandidateDto): string {
  return candidate.label ?? candidate.channelKey;
}

type Props = {
  slug: string;
  name: string;
  onOpenTab: (tab: DetailTab) => void;
};

export function PeersTab(props: Props) {
  return (
    <Stack gap={24}>
      <ConsultationPane slug={props.slug} />
      <GroupChats {...props} />
    </Stack>
  );
}

/**
 * Asking a colleague works everywhere; discussing in a group chat needs a bot
 * of the agent's own. Without one the section says only that, and where no
 * installed channel can run a bot it is gone.
 */
function GroupChats({ slug, name, onOpenTab }: Props) {
  const t = useTranslations("agents");
  // ADR 0398 — Teams-specific hints only where Teams is there.
  const teamsChats = useHasCapability("teamsChannel");
  const teamsIdentity = useHasCapability("teamsProvisioner");
  const loadErrorText = useErrorText();
  const errorText = useAgentErrorText();
  const [conflict, setConflict] = useState(false);
  const peers = useResource(() => getAgentPeerChannels(slug), [slug]);
  const identities = useResource(() => getAgentChannelIdentities(slug), [slug]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [channelType, setChannelType] = useState("");
  const [chatKey, setChatKey] = useState("");

  async function run(op: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    setConflict(false);
    await op()
      .then(() => peers.reload())
      .catch((cause: unknown) => {
        setConflict(isRevisionConflict(cause));
        setError(errorText(cause));
      });
    setBusy(false);
  }

  if (peers.error !== undefined && !peers.data) {
    return (
      <ErrorBlock
        title={t("peer.heading")}
        what={loadErrorText(peers.error)}
        error={peers.error}
        onRetry={() => void peers.reload()}
      />
    );
  }
  if (!peers.data) return <Skeleton height={260} />;

  const { mode, channels, channelTypes, available, revision } = peers.data;
  if (channelTypes.length === 0 && channels.length === 0) {
    // Not readable is not „impossible“: the section then stays.
    const botPossible =
      teamsIdentity ||
      identities.error !== undefined ||
      (identities.data?.channels.length ?? 0) > 0;
    if (!botPossible) return null;
    return (
      <Pane title={t("peer.heading")} pad={20} gap={12}>
        <span className="max-w-[72ch] text-14 leading-[1.5] text-text">
          {t("peer.needs_bot", { name })}
        </span>
        <Row>
          <Button size={32} onClick={() => onOpenTab("teams")}>
            {t("peer.set_up_bot")}
          </Button>
        </Row>
      </Pane>
    );
  }
  const activeType = channelType || channelTypes[0] || "";
  const offered = available.filter(
    (chat) =>
      chat.channelType === activeType &&
      !channels.some(
        (row) =>
          row.channelType === chat.channelType &&
          row.channelKey === chat.channelKey,
      ),
  );
  const chosen = offered.find((chat) => chat.channelKey === chatKey);
  const enabledCount = channels.filter((row) => row.enabled).length;

  return (
    <Stack gap={16}>
      <Pane
        title={t("peer.heading")}
        description={t("peer.state_summary", {
          mode: t(`peer.modes.${mode}`),
          chats: enabledCount,
        })}
        pad={20}
        gap={16}
      >
        <Stack>
          <Hint>{t("peer.hint")}</Hint>
          <Switch
            checked={mode === "on"}
            disabled={busy}
            label={t("peer.switch_label")}
            description={t(`peer.mode_hints.${mode}`)}
            onChange={(next) =>
              void run(() =>
                setAgentAgentToAgent(slug, next ? "on" : "off", revision),
              )
            }
          />
          {conflict && (
            <RevisionConflictNotice
              onReload={() => {
                setConflict(false);
                setError(null);
                void peers.reload();
              }}
            />
          )}
          {error && !conflict && <ErrorBlock what={error} />}
        </Stack>
      </Pane>
      <Pane
        flush
        title={t("peer.chats_heading")}
        description={t(
          teamsChats ? "peer.chats_hint" : "peer.chats_hint_generic",
        )}
      >
        {channels.length === 0 ? (
          <div className="p-18">
            <Hint>{t("peer.chats_empty")}</Hint>
          </div>
        ) : (
          <TableScroll>
            <Table rowHeight={44}>
              <thead>
                <tr>
                  <Th>{t("peer.table_chat")}</Th>
                  <Th>{t("peer.table_partners")}</Th>
                  <Th className="w-150">{t("peer.table_state")}</Th>
                  <Th className="w-60" />
                </tr>
              </thead>
              <tbody>
                {channels.map((row) => {
                  const chat = available.find(
                    (item) =>
                      item.channelType === row.channelType &&
                      item.channelKey === row.channelKey,
                  );
                  return (
                    <tr key={`${row.channelType}:${row.channelKey}`}>
                      <Td strong>
                        <div className="flex flex-col gap-2">
                          <span className="text-14 font-medium text-ink">
                            {chat ? candidateLabel(chat) : row.channelKey}
                          </span>
                          <Mono size={12} color="meta">
                            {row.channelType} · {row.channelKey}
                          </Mono>
                        </div>
                      </Td>
                      <Td>
                        {!chat ? (
                          <Status tone="warn">
                            {t("peer.chat_not_present")}
                          </Status>
                        ) : (
                          <div className="flex flex-col gap-2 text-13">
                            <span>
                              {chat.partners.length > 0
                                ? t("peer.chat_partners", {
                                    partners: chat.partners
                                      .map((partner) => partner.name)
                                      .join(", "),
                                  })
                                : t("peer.chat_partners_none")}
                            </span>
                            {chat.members.length > 0 && (
                              <Hint>
                                {t("peer.chat_members", {
                                  members: chat.members.join(", "),
                                })}
                              </Hint>
                            )}
                          </div>
                        )}
                      </Td>
                      <Td>
                        <Switch
                          checked={row.enabled}
                          disabled={busy}
                          aria-label={t(
                            row.enabled
                              ? "peer.chat_enabled"
                              : "peer.chat_disabled",
                          )}
                          onChange={(next) =>
                            void run(() =>
                              setAgentPeerChannel(
                                slug,
                                row.channelType,
                                row.channelKey,
                                next,
                              ),
                            )
                          }
                        />
                      </Td>
                      <Td>
                        <Button
                          size={32}
                          variant="ghost"
                          disabled={busy}
                          onClick={() =>
                            void run(() =>
                              removeAgentPeerChannel(
                                slug,
                                row.channelType,
                                row.channelKey,
                              ),
                            )
                          }
                        >
                          {t("peer.remove")}
                        </Button>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </TableScroll>
        )}
      </Pane>
      {channelTypes.length > 0 && (
        <Pane title={t("peer.add")} pad={20} gap={16}>
          <Stack>
            {offered.length === 0 ? (
              <Hint>
                {t(
                  teamsChats
                    ? "peer.no_known_chats"
                    : "peer.no_known_chats_generic",
                )}
              </Hint>
            ) : (
              <Row align="end">
                {channelTypes.length > 1 && (
                  <Select
                    className="w-160"
                    aria-label={t("peer.channel_type_label")}
                    value={activeType}
                    options={channelTypes.map((value) => ({
                      value,
                      label: value,
                      mono: true,
                    }))}
                    onChange={(value) => {
                      setChannelType(value);
                      setChatKey("");
                    }}
                  />
                )}
                <Select
                  className="w-420"
                  aria-label={t("peer.chat_select_label")}
                  placeholder={t("peer.chat_select_placeholder")}
                  value={chosen?.channelKey ?? ""}
                  options={offered.map((chat) => ({
                    value: chat.channelKey,
                    label:
                      chat.partners.length > 0
                        ? t("peer.chat_option", {
                            chat: candidateLabel(chat),
                            partners: chat.partners
                              .map((partner) => partner.name)
                              .join(", "),
                          })
                        : t("peer.chat_option_no_partners", {
                            chat: candidateLabel(chat),
                          }),
                  }))}
                  onChange={setChatKey}
                />
                <Button
                  disabled={!chosen || busy}
                  onClick={() =>
                    chosen &&
                    void run(async () => {
                      await setAgentPeerChannel(
                        slug,
                        chosen.channelType,
                        chosen.channelKey,
                        true,
                      );
                      setChatKey("");
                    })
                  }
                >
                  {t("peer.add")}
                </Button>
              </Row>
            )}
          </Stack>
        </Pane>
      )}
    </Stack>
  );
}
