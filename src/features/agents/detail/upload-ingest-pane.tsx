"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { ErrorBlock, Pane, Skeleton, Stack, Switch } from "@/components/ui";
import { ApiError } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { isRevisionConflict } from "./agent-errors";
import {
  getAgentUploadIngest,
  setAgentUploadIngest,
} from "./upload-ingest-api";
import {
  RevisionConflictNotice,
  useAgentErrorText,
} from "./use-agent-error-text";

/**
 * ADR-0433 — may the agent's model read files people send it? Off: the model
 * gets a placeholder only; plugins that pass files on keep working. Applies
 * from the next turn.
 */
export function UploadIngestPane({ slug }: { slug: string }) {
  const t = useTranslations("agent_detail");
  const errorText = useAgentErrorText();
  const ingest = useResource(() => getAgentUploadIngest(slug), [slug]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  if (ingest.error !== undefined && !ingest.data) {
    // An older kernel has no such setting: nothing to show.
    if (ingest.error instanceof ApiError && ingest.error.status === 404) {
      return null;
    }
    return (
      <ErrorBlock
        title={t("upload_ingest.title")}
        what={errorText(ingest.error)}
        error={ingest.error}
        onRetry={() => void ingest.reload()}
      />
    );
  }
  if (!ingest.data) return <Skeleton height={140} />;
  const on = ingest.data.upload_ingest === "on";
  const { revision } = ingest.data;

  async function toggle(next: boolean) {
    setBusy(true);
    setError(null);
    setConflict(false);
    await setAgentUploadIngest(slug, next ? "on" : "off", revision)
      .then(() => ingest.reload())
      .catch((cause: unknown) => {
        setConflict(isRevisionConflict(cause));
        setError(errorText(cause));
      });
    setBusy(false);
  }

  return (
    <Pane
      title={t("upload_ingest.title")}
      description={t("upload_ingest.hint")}
      pad={20}
      gap={16}
    >
      <Stack>
        <Switch
          checked={on}
          disabled={busy}
          label={t("upload_ingest.label")}
          description={t(
            on ? "upload_ingest.on_hint" : "upload_ingest.off_hint",
          )}
          onChange={(next) => void toggle(next)}
        />
        {conflict && (
          <RevisionConflictNotice
            onReload={() => {
              setConflict(false);
              setError(null);
              void ingest.reload();
            }}
          />
        )}
        {error && !conflict && <ErrorBlock what={error} />}
      </Stack>
    </Pane>
  );
}
