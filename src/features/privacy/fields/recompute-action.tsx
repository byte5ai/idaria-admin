"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  BusyNotice,
  Button,
  ConfirmAction,
  Fact,
  FactGrid,
  Hint,
  Skeleton,
  Stack,
} from "@/components/ui";
import { recomputeFieldClassifications } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { previewRecompute } from "./api";

function RecomputePreview() {
  const t = useTranslations("privacy_fields");
  const preview = useResource(previewRecompute);
  const data = preview.data;
  return (
    <Stack>
      {preview.loading && !data && <Skeleton height={56} />}
      {data && (
        <FactGrid columns={3}>
          <Fact label={t("recompute.candidates")}>{data.candidates}</Fact>
          <Fact label={t("recompute.eligible")}>{data.eligible}</Fact>
          <Fact label={t("recompute.would_revoke")}>{data.wouldRevoke}</Fact>
        </FactGrid>
      )}
      {data && !data.enabled && <Hint>{t("recompute.auto_off")}</Hint>}
      {preview.error != null && !data && (
        <Hint>{t("recompute.preview_error")}</Hint>
      )}
      <Hint>{t("recompute.cost")}</Hint>
    </Stack>
  );
}

export function RecomputeAction({ onDone }: { onDone: () => Promise<void> }) {
  const t = useTranslations("privacy_fields");
  const [running, setRunning] = useState(false);

  const recompute = async () => {
    setRunning(true);
    await recomputeFieldClassifications()
      .then(() => onDone())
      .finally(() => setRunning(false));
  };

  return (
    <ConfirmAction
      level={1}
      confirmVariant="primary"
      width={520}
      title={t("recompute.title")}
      confirmLabel={t("button.recompute_confirm")}
      onConfirm={recompute}
      trigger={({ start, busy }) => (
        <Button icon="refresh" loading={busy} onClick={start}>
          {t("button.recompute")}
        </Button>
      )}
    >
      {running ? (
        <BusyNotice label={t("recompute.running")} />
      ) : (
        <RecomputePreview />
      )}
    </ConfirmAction>
  );
}
