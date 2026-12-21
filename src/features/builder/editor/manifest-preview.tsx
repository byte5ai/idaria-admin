"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { ErrorBlock, Hint, Pre, Stack, TextLink } from "@/components/ui";
import { fetchBuilderManifestPreview } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { useWorkspace } from "../workspace-context";
import { Disclosure } from "./shared";

/** Collapsed by default; follows spec changes while it is open. */
export function ManifestPreview() {
  const t = useTranslations("builder.editor");
  const { draft, specRevision } = useWorkspace();
  const [open, setOpen] = useState(false);
  const preview = useResource(
    async () => (open ? fetchBuilderManifestPreview(draft.id) : null),
    [open, draft.id, specRevision],
  );

  return (
    <Disclosure
      label={t("spec.manifest_title")}
      open={open}
      onOpenChange={setOpen}
      aside={
        open ? (
          <TextLink
            icon="refresh"
            disabled={preview.loading}
            onClick={() => void preview.reload()}
          >
            {t("button.refresh")}
          </TextLink>
        ) : undefined
      }
    >
      <Stack gap={8}>
        {preview.loading ? (
          <Hint>{t("spec.manifest_loading")}</Hint>
        ) : preview.error !== undefined ? (
          <ErrorBlock error={preview.error} what={t("spec.manifest_failed")} />
        ) : preview.data ? (
          <Pre className="max-h-420 overflow-y-auto">
            {preview.data.manifest}
          </Pre>
        ) : null}
      </Stack>
    </Disclosure>
  );
}
