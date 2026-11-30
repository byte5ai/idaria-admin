"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  ErrorBlock,
  Hint,
  Pane,
  Skeleton,
  Stack,
  Switch,
} from "@/components/ui";
import { getAgentFastLane, setAgentFastLane } from "@/lib/core/agents";
import { useResource } from "@/lib/use-resource";

import { isRevisionConflict } from "./agent-errors";
import {
  RevisionConflictNotice,
  useAgentErrorText,
} from "./use-agent-error-text";

/** #1876 — simple data questions answered without the full agent loop. */
export function FastLanePane({ slug }: { slug: string }) {
  const t = useTranslations("agent_detail");
  const errorText = useAgentErrorText();
  const lane = useResource(() => getAgentFastLane(slug), [slug]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  if (lane.error !== undefined && !lane.data) {
    return (
      <ErrorBlock
        title={t("fast_lane.title")}
        what={errorText(lane.error)}
        error={lane.error}
        onRetry={() => void lane.reload()}
      />
    );
  }
  if (!lane.data) return <Skeleton height={140} />;
  const { enabled, available, revision } = lane.data;

  async function toggle(next: boolean) {
    setBusy(true);
    setError(null);
    setConflict(false);
    await setAgentFastLane(slug, next, revision)
      .then(() => lane.reload())
      .catch((cause: unknown) => {
        setConflict(isRevisionConflict(cause));
        setError(errorText(cause));
      });
    setBusy(false);
  }

  return (
    <Pane
      title={t("fast_lane.title")}
      description={t("fast_lane.hint")}
      pad={20}
      gap={16}
    >
      <Stack>
        {available ? (
          <Switch
            checked={enabled}
            disabled={busy}
            label={t("fast_lane.label")}
            description={t(
              enabled ? "fast_lane.on_hint" : "fast_lane.off_hint",
            )}
            onChange={(next) => void toggle(next)}
          />
        ) : (
          <Hint>{t("fast_lane.unavailable")}</Hint>
        )}
        {conflict && (
          <RevisionConflictNotice
            onReload={() => {
              setConflict(false);
              setError(null);
              void lane.reload();
            }}
          />
        )}
        {error && !conflict && <ErrorBlock what={error} />}
      </Stack>
    </Pane>
  );
}
