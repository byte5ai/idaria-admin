"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ErrorBlock,
  Field,
  Hint,
  Pane,
  Stack,
  TextArea,
  TextInput,
} from "@/components/ui";
import { type ConductorEmitResult, emitConductorEvent } from "@/lib/core/api";

import { safeJson } from "./api";
import { useClickGuard } from "./use-click-guard";

/** Fires a domain event; every active workflow with a matching trigger starts. */
export function Testbank({ onEmitted }: { onEmitted: () => void }) {
  const t = useTranslations("workflows");
  const guard = useClickGuard();
  const [eventId, setEventId] = useState("github.pull_request.merged");
  const [payload, setPayload] = useState('{ "base": "main" }');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ConductorEmitResult | null>(null);
  const [failure, setFailure] = useState<unknown>(undefined);

  const parsed = payload.trim() ? safeJson(payload) : {};
  const invalid = parsed === undefined;

  const emit = async () => {
    if (!guard() || invalid) return;
    setBusy(true);
    setResult(null);
    setFailure(undefined);
    await emitConductorEvent(eventId.trim(), parsed)
      .then((emitted) => {
        setResult(emitted);
        onEmitted();
        return emitted;
      })
      .catch((error: unknown) => setFailure(error));
    setBusy(false);
  };

  return (
    <Pane title={t("testbank.title")} description={t("testbank.subtitle")}>
      <Stack>
        <Field label={t("testbank.event")} required>
          <TextInput
            mono
            value={eventId}
            onChange={(event) => setEventId(event.target.value)}
          />
        </Field>
        <Field
          label={t("testbank.payload")}
          error={invalid ? t("testbank.payload_invalid") : undefined}
        >
          <TextArea
            mono
            rows={5}
            value={payload}
            onChange={(event) => setPayload(event.target.value)}
          />
        </Field>
        <div>
          <Button
            variant="primary"
            loading={busy}
            disabled={busy || invalid || !eventId.trim()}
            onClick={() => void emit()}
          >
            {t("testbank.emit")}
          </Button>
        </div>
        {result && (
          <Hint>
            {t("testbank.result", {
              matched: result.matchedWorkflows,
              started: result.startedRuns.length,
            })}
          </Hint>
        )}
        {failure !== undefined && <ErrorBlock error={failure} />}
      </Stack>
    </Pane>
  );
}
