"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button, ErrorBlock, InlineNotice, Stack } from "@/components/ui";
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
 * ADR-0433 — an assigned plugin reads files only for an agent whose model
 * does not read them. While the agent's model still reads files, the plugin
 * passes none on: offer to switch the agent's setting off, and say why.
 */
export function UploadIngestOffer({
  slug,
  plugins,
}: {
  slug: string;
  /** Names of the assigned plugins that require upload ingest off. */
  plugins: readonly string[];
}) {
  const t = useTranslations("agent_detail");
  const errorText = useAgentErrorText();
  const ingest = useResource(() => getAgentUploadIngest(slug), [slug]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  // Unknown (older kernel, read failed) or already off: nothing to offer.
  if (plugins.length === 0 || ingest.data?.upload_ingest !== "on") return null;
  const { revision } = ingest.data;

  async function switchOff() {
    setBusy(true);
    setError(null);
    setConflict(false);
    await setAgentUploadIngest(slug, "off", revision)
      .then(() => ingest.reload())
      .catch((cause: unknown) => {
        setConflict(isRevisionConflict(cause));
        setError(errorText(cause));
      });
    setBusy(false);
  }

  return (
    <Stack gap={8}>
      <InlineNotice
        tone="warn"
        title={t("upload_ingest.offer_title", {
          count: plugins.length,
          plugins: plugins.join(", "),
        })}
        actions={
          <Button size={32} loading={busy} onClick={() => void switchOff()}>
            {t("upload_ingest.offer_switch_off")}
          </Button>
        }
      >
        {t("upload_ingest.offer_why")}
      </InlineNotice>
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
  );
}
