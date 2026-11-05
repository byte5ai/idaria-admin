"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";

import { Hint, Pre, Stack, TextLink } from "@/components/ui";
import { fetchBuilderManifestPreview } from "@/lib/core/api";

import { useWorkspace } from "../workspace-context";
import { Disclosure, errorText } from "./shared";

/** Collapsed by default; follows spec changes while it is open. */
export function ManifestPreview() {
  const t = useTranslations("builder.editor");
  const { draft, specRevision } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [manifest, setManifest] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const draftId = draft.id;

  const refresh = useCallback(async () => {
    setBusy(true);
    await fetchBuilderManifestPreview(draftId)
      .then((response) => {
        setManifest(response.manifest);
        setError(null);
        return response;
      })
      .catch((err: unknown) => setError(errorText(err)));
    setBusy(false);
  }, [draftId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on open and on spec change
    if (open) void refresh();
  }, [open, refresh, specRevision]);

  return (
    <Disclosure
      label={t("spec.manifest_title")}
      open={open}
      onOpenChange={setOpen}
      aside={
        open ? (
          <TextLink
            icon="refresh"
            disabled={busy}
            onClick={() => void refresh()}
          >
            {t("button.refresh")}
          </TextLink>
        ) : undefined
      }
    >
      <Stack gap={8}>
        {error && (
          <span role="alert" className="text-13 text-status-danger">
            {error}
          </span>
        )}
        {manifest ? (
          <Pre className="max-h-420 overflow-y-auto">{manifest}</Pre>
        ) : (
          <Hint>{t("spec.manifest_loading")}</Hint>
        )}
      </Stack>
    </Disclosure>
  );
}
