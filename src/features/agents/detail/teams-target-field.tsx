"use client";

import { useTranslations } from "next-intl";

import {
  Field,
  Hint,
  InlineNotice,
  Row,
  Select,
  Skeleton,
  Stack,
  TextInput,
  TextLink,
} from "@/components/ui";
import type {
  AgentTeamsTargetsDto,
  TeamsTargetListingUnavailable,
} from "@/lib/core/agents";
import {
  classifyKnownTeamsTarget,
  type KnownTeamsTarget,
  TEAMS_TARGET_EXAMPLES,
  type TeamsTargetKind,
} from "@/lib/core/teams-install-target";

import { TeamsChatSearch } from "./teams-chat-search";

export type TeamsTarget = { id: string; known?: KnownTeamsTarget };

/** #2043 reasons the older catalogue has no sentence for. */
const DETAIL_REASONS: readonly TeamsTargetListingUnavailable[] = [
  "loading",
  "not_requested",
];

const CHAT_KIND = {
  group: "group-chat",
  oneOnOne: "one-on-one-chat",
  meeting: "group-chat",
} as const;

const CHAT_LABEL = {
  group: "group",
  oneOnOne: "one_on_one",
  meeting: "meeting",
} as const;

function kindKey(kind: TeamsTargetKind) {
  return kind.replaceAll("-", "_");
}

/** Pick from the tenant, or type an id with a live verdict. Three call sites. */
export function TeamsTargetField({
  slug,
  targets,
  loading,
  value,
  disabled,
  onChange,
}: {
  /** The agent, for the chat search (#2043). */
  slug: string;
  targets: AgentTeamsTargetsDto | undefined;
  loading: boolean;
  value: TeamsTarget;
  disabled: boolean;
  onChange: (next: TeamsTarget) => void;
}) {
  const t = useTranslations("orchestrators");
  const tDetail = useTranslations("agent_detail");
  const unavailable = (
    half: "teams" | "chats",
    reason: TeamsTargetListingUnavailable | undefined,
  ) =>
    reason && DETAIL_REASONS.includes(reason)
      ? tDetail(`teams_target.unavailable.${half}.${reason}`)
      : t(`teams_target.unavailable.${half}.${reason}`, {
          scope: "Chat.ReadBasic",
        });
  const classified = classifyKnownTeamsTarget(value.id, value.known);
  const teams = targets?.teams;
  const chats = targets?.chats;
  const searchChats =
    chats !== undefined && !chats.available && chats.reason === "not_requested";

  return (
    <Stack>
      {loading && !targets && <Skeleton height={42} />}
      {targets && (
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-16">
          <Field
            label={t("teams_target.teams_label")}
            hint={
              teams?.available
                ? teams.items.length === 0
                  ? t("teams_target.teams_empty")
                  : undefined
                : unavailable("teams", teams?.reason)
            }
          >
            <Select
              searchable
              disabled={
                disabled || !teams?.available || teams.items.length === 0
              }
              placeholder={t("teams_target.choose")}
              value={value.known?.kind === "team" ? value.id : ""}
              options={(teams?.available ? teams.items : []).map((team) => ({
                value: team.id,
                label: team.displayName,
              }))}
              onChange={(id) => onChange({ id, known: { id, kind: "team" } })}
            />
          </Field>
          {searchChats ? (
            <TeamsChatSearch
              slug={slug}
              recent={targets.recent}
              value={value.id}
              disabled={disabled}
              onSelect={(id, kind) => onChange({ id, known: { id, kind } })}
            />
          ) : (
            <Field
              label={t("teams_target.chats_label")}
              hint={
                chats?.available
                  ? chats.items.length === 0
                    ? t("teams_target.chats_empty")
                    : undefined
                  : unavailable("chats", chats?.reason)
              }
            >
              <Select
                searchable
                disabled={
                  disabled || !chats?.available || chats.items.length === 0
                }
                placeholder={t("teams_target.choose")}
                value={
                  value.known && value.known.kind !== "team" ? value.id : ""
                }
                options={(chats?.available ? chats.items : []).map((chat) => ({
                  value: chat.id,
                  label:
                    chat.topic ??
                    (chat.memberNames && chat.memberNames.length > 0
                      ? chat.memberNames.join(", ")
                      : chat.id),
                  description: t(
                    `teams_target.chat_type.${CHAT_LABEL[chat.chatType]}`,
                  ),
                }))}
                onChange={(id) => {
                  const chat = chats?.available
                    ? chats.items.find((item) => item.id === id)
                    : undefined;
                  onChange({
                    id,
                    known: {
                      id,
                      kind: CHAT_KIND[chat?.chatType ?? "group"],
                    },
                  });
                }}
              />
            </Field>
          )}
        </div>
      )}
      <Field
        label={t("teams_install.field_target")}
        hint={t("teams_install.field_target_hint")}
        required
      >
        <TextInput
          mono
          disabled={disabled}
          value={value.id}
          invalid={
            classified.kind === "channel" || classified.kind === "unrecognised"
          }
          onChange={(event) => onChange({ id: event.target.value })}
        />
      </Field>
      {(classified.kind === "team" ||
        classified.kind === "group-chat" ||
        classified.kind === "one-on-one-chat") && (
        <Hint>
          {t(
            value.known
              ? "teams_install.target_kind_from_list_label"
              : "teams_install.target_kind_label",
            {
              kind: t(`teams_install.target_kind.${kindKey(classified.kind)}`),
            },
          )}
        </Hint>
      )}
      {classified.kind === "channel" && (
        <InlineNotice tone="warn" title={t("teams_install.target_channel")} />
      )}
      {classified.kind === "unrecognised" && (
        <InlineNotice
          tone="warn"
          title={t("teams_install.target_unrecognised")}
        />
      )}
      {classified.kind === "ambiguous" && (
        <InlineNotice tone="warn" title={t("teams_install.target_ambiguous")}>
          <Row gap={14}>
            <TextLink onClick={() => onChange({ id: classified.asTeamId })}>
              {t("teams_install.target_ambiguous_use_team")}
            </TextLink>
            <TextLink
              onClick={() => onChange({ id: classified.asGroupChatId })}
            >
              {t("teams_install.target_ambiguous_use_chat")}
            </TextLink>
          </Row>
        </InlineNotice>
      )}
      {classified.kind === "empty" && (
        <Hint>
          {t("teams_install.target_examples", {
            team: TEAMS_TARGET_EXAMPLES.team,
            groupChat: TEAMS_TARGET_EXAMPLES.groupChat,
            legacyGroupChat: TEAMS_TARGET_EXAMPLES.legacyGroupChat,
          })}
        </Hint>
      )}
    </Stack>
  );
}
