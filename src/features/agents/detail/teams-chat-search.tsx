"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Field, Hint, SearchInput, Select, Stack } from "@/components/ui";
import type {
  TeamsChatOptionDto,
  TeamsRecentTargetDto,
} from "@/lib/core/agents";
import type { TeamsTargetKind } from "@/lib/core/teams-install-target";

import { useChatSearch } from "./use-teams-targets";

const CHAT_LABEL = {
  group: "group",
  oneOnOne: "one_on_one",
  meeting: "meeting",
} as const;

export function chatKindOf(
  chat: TeamsChatOptionDto | undefined,
): TeamsTargetKind {
  return chat?.chatType === "oneOnOne" ? "one-on-one-chat" : "group-chat";
}

export function chatOptionLabel(chat: TeamsChatOptionDto): string {
  if (chat.topic !== null) return chat.topic;
  if (chat.memberNames && chat.memberNames.length > 0) {
    return chat.memberNames.join(", ");
  }
  return chat.id;
}

/**
 * #2043 — the tenant's chats are listed only for a search, never just to open
 * the picker. The default is what the instance already knows: chats its bots
 * are in. Everything else is found by a search the server runs.
 */
export function TeamsChatSearch({
  slug,
  recent,
  value,
  disabled,
  onSelect,
}: {
  slug: string;
  recent: readonly TeamsRecentTargetDto[] | undefined;
  value: string;
  disabled: boolean;
  onSelect: (id: string, kind: TeamsTargetKind) => void;
}) {
  const t = useTranslations("orchestrators");
  const tDetail = useTranslations("agent_detail");
  const [text, setText] = useState("");
  const search = useChatSearch(slug, text);

  return (
    <Stack gap={12}>
      {recent !== undefined && (
        <Field
          label={tDetail("teams_target.recent_label")}
          hint={
            recent.length === 0
              ? tDetail("teams_target.recent_empty")
              : undefined
          }
        >
          <Select
            searchable
            disabled={disabled || recent.length === 0}
            placeholder={t("teams_target.choose")}
            value={recent.some((chat) => chat.id === value) ? value : ""}
            options={recent.map((chat) => ({
              value: chat.id,
              label: chat.label ?? chat.id,
              description: [
                t(
                  `teams_target.chat_type.${chat.kind === "one-on-one-chat" ? "one_on_one" : "group"}`,
                ),
                ...(chat.knownToThisBot
                  ? [tDetail("teams_target.recent_this_bot")]
                  : []),
              ].join(" · "),
            }))}
            onChange={(id) =>
              onSelect(
                id,
                recent.find((chat) => chat.id === id)?.kind ?? "group-chat",
              )
            }
          />
        </Field>
      )}
      <Stack gap={6}>
        <SearchInput
          label={tDetail("teams_target.search_label")}
          placeholder={tDetail("teams_target.search_placeholder")}
          disabled={disabled}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        {search.phase === "idle" && (
          <Hint>{tDetail("teams_target.search_hint")}</Hint>
        )}
        {search.phase === "searching" && (
          <Hint>
            {tDetail("teams_target.searching", { query: search.query })}
          </Hint>
        )}
      </Stack>
      {search.phase === "done" &&
        (search.chats.available ? (
          search.chats.items.length === 0 ? (
            <Hint>
              {tDetail("teams_target.search_none", { query: search.query })}
            </Hint>
          ) : (
            <Field
              label={tDetail("teams_target.search_results", {
                query: search.query,
              })}
            >
              <Select
                searchable
                disabled={disabled}
                placeholder={t("teams_target.choose")}
                value={
                  search.chats.items.some((chat) => chat.id === value)
                    ? value
                    : ""
                }
                options={search.chats.items.map((chat) => ({
                  value: chat.id,
                  label: chatOptionLabel(chat),
                  description: t(
                    `teams_target.chat_type.${CHAT_LABEL[chat.chatType]}`,
                  ),
                }))}
                onChange={(id) =>
                  onSelect(
                    id,
                    chatKindOf(
                      search.chats.available
                        ? search.chats.items.find((chat) => chat.id === id)
                        : undefined,
                    ),
                  )
                }
              />
            </Field>
          )
        ) : (
          <Hint>
            {tDetail(`teams_target.unavailable.chats.${search.chats.reason}`, {
              scope: "Chat.ReadBasic",
            })}
          </Hint>
        ))}
    </Stack>
  );
}
