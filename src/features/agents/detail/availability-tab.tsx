"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ErrorBlock,
  Hint,
  Pane,
  Row,
  Skeleton,
  Stack,
  Status,
} from "@/components/ui";
import type { AgentAvailability } from "@/lib/core/agent-availability";
import { listOperatorChannels } from "@/lib/core/channels";
import { useResource } from "@/lib/use-resource";

import { AvailabilityEditor } from "../shared/availability-editor";
import { useBroadReachConfirm } from "../shared/broad-reach";
import { roomLabelIndex } from "../shared/room-access-lines";
import { RoomAccessSection } from "../shared/room-access-section";
import { isRevisionConflict } from "./agent-errors";
import {
  getConfigRevisions,
  sameAvailability,
  saveAvailability,
} from "./availability-logic";
import { useReportUnsaved } from "./unsaved-guard";
import {
  RevisionConflictNotice,
  useAgentErrorText,
} from "./use-agent-error-text";

function Editor({
  slug,
  saved,
  revision,
  onSaved,
  onReload,
}: {
  slug: string;
  saved: AgentAvailability;
  revision: number | undefined;
  onSaved: () => Promise<void>;
  onReload: () => Promise<void>;
}) {
  const t = useTranslations("agent_detail");
  const errorText = useAgentErrorText();
  const broadReach = useBroadReachConfirm();
  const [draft, setDraft] = useState(saved);
  const [discards, setDiscards] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  const dirty = !sameAvailability(draft, saved);
  useReportUnsaved("availability", dirty);

  async function save() {
    setBusy(true);
    setError(null);
    setConflict(false);
    // A lead that becomes available to everyone opens what its team
    // delivers; the kernel asks first, and declining saves nothing.
    await broadReach
      .guard(slug, (confirm) =>
        saveAvailability(slug, draft, revision, confirm).then(() => true),
      )
      .then((saved) => (saved ? onSaved() : undefined))
      .catch((cause: unknown) => {
        setConflict(isRevisionConflict(cause));
        setError(errorText(cause));
      });
    setBusy(false);
  }

  return (
    <Pane pad={20} gap={16}>
      {broadReach.dialog}
      <Stack gap={16}>
        <AvailabilityEditor
          key={discards}
          value={draft}
          disabled={busy}
          onChange={setDraft}
        />
        {conflict && (
          <RevisionConflictNotice onReload={() => void onReload()} />
        )}
        {error && !conflict && <ErrorBlock what={error} />}
        <Row>
          <Button
            variant="primary"
            disabled={!dirty}
            loading={busy}
            onClick={() => void save()}
          >
            {t("availability.save")}
          </Button>
          {dirty && (
            <>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setDraft(saved);
                  // The editor keeps its own answer; it starts afresh.
                  setDiscards((count) => count + 1);
                }}
              >
                {t("button.discard")}
              </Button>
              <Status tone="warn">{t("status.unsaved")}</Status>
            </>
          )}
        </Row>
      </Stack>
    </Pane>
  );
}

/**
 * The rooms the agent was given to by invitation or by a line (ADR 0389),
 * named as the channels report the conversations. A pane only when there is
 * something to show.
 */
function RoomAccessPane({ slug, name }: { slug: string; name: string }) {
  const t = useTranslations("agent_org");
  const channels = useResource(() => listOperatorChannels(), []);
  const labelOf = roomLabelIndex(
    (channels.data?.channels ?? []).map((channel) => ({
      channelType: channel.channel_type,
      key: channel.channel_key,
      label: channel.label,
    })),
  );
  return (
    <RoomAccessSection
      slug={slug}
      agentName={name}
      labelOf={labelOf}
      frame={(content) => (
        <Pane title={t("room_access.title")} pad={20}>
          {content}
        </Pane>
      )}
    />
  );
}

/** Who may reach the agent (spec 2042 §5.3). A new agent reaches nobody. */
export function AvailabilityTab({
  slug,
  name,
  availability,
  reloadAgent,
}: {
  slug: string;
  /** Shows the rooms the agent was given to; the canvas has its own list. */
  name?: string;
  availability: AgentAvailability | undefined;
  reloadAgent: () => Promise<void>;
}) {
  return (
    <Stack gap={24}>
      <SavedAvailability
        slug={slug}
        availability={availability}
        reloadAgent={reloadAgent}
      />
      {name !== undefined && <RoomAccessPane slug={slug} name={name} />}
    </Stack>
  );
}

function SavedAvailability({
  slug,
  availability,
  reloadAgent,
}: {
  slug: string;
  availability: AgentAvailability | undefined;
  reloadAgent: () => Promise<void>;
}) {
  const t = useTranslations("agent_detail");
  const revisions = useResource(() => getConfigRevisions(slug), [slug]);

  if (availability === undefined) {
    return (
      <Pane title={t("availability.title")} pad={20}>
        <Hint>{t("availability.not_reported")}</Hint>
      </Pane>
    );
  }
  if (revisions.loading && !revisions.data && revisions.error === undefined) {
    return <Skeleton height={320} />;
  }
  // Without the revision read the form still works; the save is then unchecked.
  const revision =
    revisions.data?.["availability"] ?? (revisions.data ? 0 : undefined);
  const key = `${slug}:${String(revision)}:${JSON.stringify(availability)}`;

  async function reload() {
    await Promise.all([reloadAgent(), revisions.reload()]);
  }

  return (
    <Editor
      key={key}
      slug={slug}
      saved={availability}
      revision={revision}
      onSaved={reload}
      onReload={reload}
    />
  );
}
