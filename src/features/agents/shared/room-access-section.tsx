"use client";

import { useFormatter, useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";

import {
  ConfirmAction,
  Hint,
  InlineNotice,
  KeyValueRow,
  Mono,
  Stack,
  Status,
  TextLink,
} from "@/components/ui";
import { useResource } from "@/lib/use-resource";

import {
  getAgentRoomAccess,
  refreshRoomAccess,
  revokeRoomAccess,
  type UncoveredPerson,
} from "./room-access";
import {
  type RoomAccessFeedback,
  roomAccessFeedback,
  type RoomAccessLine,
  roomAccessLines,
  roomAccessTotal,
  type RoomLabelOf,
} from "./room-access-lines";

const channelName = (type: string) =>
  type.charAt(0).toUpperCase() + type.slice(1);

/** „Teams · Gruppenchat“; an unnamed room shows its id, shortened, in mono. */
export function RoomName({
  channelType,
  label,
  named,
}: {
  channelType: string;
  label: string;
  named: boolean;
}) {
  return (
    <span className="text-13 font-medium text-ink">
      {channelName(channelType)} ·{" "}
      {named ? label : <Mono size={13}>{label}</Mono>}
    </span>
  );
}

/**
 * What a line or a refresh gave the people of a room. `context` says which
 * of the two the title speaks of.
 */
export function RoomAccessFeedbackNotice({
  feedback,
  agentName,
  room,
  context,
  onDismiss,
}: {
  feedback: RoomAccessFeedback;
  agentName: string;
  room: string;
  context: "line" | "refresh";
  onDismiss?: () => void;
}) {
  const t = useTranslations("agent_org");
  const values = {
    name: agentName,
    room,
    count: feedback.covered,
    not_covered: feedback.notCovered,
  };
  const granted = feedback.key === "granted";
  return (
    <InlineNotice
      tone={feedback.tone}
      title={t(
        granted
          ? "room_access.feedback.granted_title"
          : `room_access.feedback.${context}_none_title`,
        values,
      )}
      onDismiss={onDismiss}
    >
      <Stack gap={4}>
        <span>
          {t(`room_access.feedback.${feedback.key}`, values)}
          {feedback.notCovered > 0 &&
            ` ${t("room_access.feedback.not_covered", values)}`}
        </span>
        {feedback.detail && (
          <Mono size={12} color="meta">
            {feedback.detail}
          </Mono>
        )}
      </Stack>
    </InlineNotice>
  );
}

function personLabel(person: UncoveredPerson): string | null {
  return person.name ?? person.principal?.replace(/^user:/, "") ?? null;
}

function NotCovered({ people }: { people: readonly UncoveredPerson[] }) {
  const t = useTranslations("agent_org");
  return (
    <Stack gap={2}>
      <Hint>{t("room_access.not_covered", { count: people.length })}</Hint>
      {people.map((person, index) => (
        <span
          // Unnamed people have no key of their own.
          key={`${person.principal ?? ""}\u0000${person.name ?? ""}\u0000${index}`}
          className="text-12 text-meta"
        >
          {personLabel(person) ?? t("room_access.unnamed")} ·{" "}
          {t(`room_access.reason.${person.reason}`)}
        </span>
      ))}
    </Stack>
  );
}

function RoomLine({
  slug,
  agentName,
  line,
  onChanged,
}: {
  slug: string;
  agentName: string;
  line: RoomAccessLine;
  onChanged: () => Promise<void>;
}) {
  const t = useTranslations("agent_org");
  const format = useFormatter();
  const [feedback, setFeedback] = useState<RoomAccessFeedback | null>(null);
  const roomText = `${channelName(line.channelType)} · ${line.label}`;
  const values = { name: agentName, room: roomText };
  const sourceKey =
    line.sources.length > 1
      ? "both"
      : (line.sources[0] ?? (line.botPresent ? "invitation" : "binding"));
  const givers = (list: readonly string[]) =>
    format.list(
      list.map((giver) => giver.replace(/^user:/, "")),
      { type: "conjunction" },
    );
  const held = line.active + line.resting;
  return (
    <Stack gap={4}>
      <RoomName
        channelType={line.channelType}
        label={line.label}
        named={line.named}
      />
      <span className="text-13 text-text">
        <span className="tabular-nums">
          {t("room_access.people", { count: line.active })}
        </span>
        {" · "}
        {t(`room_access.source.${sourceKey}`)}
        {line.givers.length > 0 &&
          ` · ${t("room_access.given_by", { givers: givers(line.givers) })}`}
      </span>
      {line.resting > 0 && (
        <span className="text-13 text-meta">
          {t("room_access.resting", {
            count: line.resting,
            givers: givers(line.restingGivers),
            name: agentName,
          })}
        </span>
      )}
      {line.refusal && (
        <Hint>{t(`room_access.refusal.${line.refusal}`, values)}</Hint>
      )}
      {line.notCovered.length > 0 && <NotCovered people={line.notCovered} />}
      {feedback && (
        <RoomAccessFeedbackNotice
          feedback={feedback}
          agentName={agentName}
          room={roomText}
          context="refresh"
          onDismiss={() => setFeedback(null)}
        />
      )}
      <div className="flex flex-wrap items-center gap-12">
        <ConfirmAction
          level={1}
          confirmVariant="primary"
          title={t("room_access.refresh_title", values)}
          confirmLabel={t("room_access.refresh_confirm")}
          onConfirm={async () => {
            const result = await refreshRoomAccess(
              slug,
              line.channelType,
              line.conversationId,
            );
            setFeedback(roomAccessFeedback(result));
            await onChanged();
          }}
          trigger={({ start, busy }) => (
            <TextLink icon="refresh" disabled={busy} onClick={start}>
              {t("room_access.refresh")}
            </TextLink>
          )}
        >
          {t("room_access.refresh_body", values)}
        </ConfirmAction>
        {held > 0 && (
          <ConfirmAction
            level={1}
            tone="warn"
            title={t("room_access.revoke_title", values)}
            confirmLabel={t("room_access.revoke_confirm")}
            onConfirm={async () => {
              setFeedback(null);
              await revokeRoomAccess(
                slug,
                line.channelType,
                line.conversationId,
              );
              await onChanged();
            }}
            trigger={({ start, busy }) => (
              <TextLink disabled={busy} onClick={start}>
                {t("room_access.revoke")}
              </TextLink>
            )}
          >
            {t("room_access.revoke_body", { ...values, count: held })}
          </ConfirmAction>
        )}
      </div>
    </Stack>
  );
}

/**
 * The rooms an agent was given to by invitation or by a line (ADR 0389), in
 * addition to its own availability. Shows nothing on a kernel that does not
 * know room access, and nothing while the agent has no room.
 */
export function RoomAccessSection({
  slug,
  agentName,
  labelOf,
  reloadKey,
  frame = (content) => content,
}: {
  slug: string;
  agentName: string;
  labelOf: RoomLabelOf;
  /** Changes when something the list depends on was written elsewhere. */
  reloadKey?: string;
  /** Wraps the section, e.g. in a pane; not called when it shows nothing. */
  frame?: (content: ReactNode) => ReactNode;
}) {
  const t = useTranslations("agent_org");
  const rooms = useResource(() => getAgentRoomAccess(slug), [slug, reloadKey]);
  if (rooms.error !== undefined) {
    return frame(
      <KeyValueRow label={t("room_access.label")}>
        <Status tone="rest">{t("room_access.unavailable")}</Status>
      </KeyValueRow>,
    );
  }
  // Loading, an older kernel (null) and no room at all show nothing.
  if (!rooms.data || rooms.data.length === 0) return null;
  const total = roomAccessTotal(rooms.data);
  const lines = roomAccessLines(rooms.data, labelOf);
  return frame(
    <Stack gap={8}>
      <KeyValueRow label={t("room_access.label")}>
        <span className="tabular-nums">
          {total.rooms === 0
            ? t("room_access.total_none")
            : t("room_access.total", total)}
        </span>
      </KeyValueRow>
      <Hint>{t("room_access.hint", { name: agentName })}</Hint>
      {lines.map((line) => (
        <RoomLine
          key={`${line.channelType}\u0000${line.conversationId}`}
          slug={slug}
          agentName={agentName}
          line={line}
          onChanged={rooms.reload}
        />
      ))}
    </Stack>,
  );
}
