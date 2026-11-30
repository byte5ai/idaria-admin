"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  ConfirmAction,
  Field,
  Hint,
  Pane,
  Row,
  Stack,
  TextInput,
} from "@/components/ui";
import {
  reapSandboxes,
  type SandboxReaperBounds,
  type SandboxReapResponse,
} from "@/lib/core/admin-sandboxes";

import { CodedError } from "../../shared/coded-error";
import { defaultIdleHours, idleMinutes } from "./idle-threshold";

function ScopeList({ keys }: { keys: readonly string[] }) {
  if (keys.length === 0) return null;
  return (
    <Stack gap={4}>
      {keys.map((key) => (
        <Code key={key} color="text">
          {key}
        </Code>
      ))}
    </Stack>
  );
}

function ReapResult({ result }: { result: SandboxReapResponse }) {
  const t = useTranslations("sandboxes");
  if (result.dry_run) {
    return (
      <Stack gap={6}>
        <span className="text-14 text-ink">
          {t("reaper.preview_result", { count: result.candidates.length })}
        </span>
        <ScopeList keys={result.candidates} />
      </Stack>
    );
  }
  return (
    <Stack gap={6}>
      <span className="text-14 text-ink">
        {t("reaper.sweep_result", {
          reaped: result.reaped.length,
          failed: result.failed.length,
        })}
      </span>
      <ScopeList keys={result.failed} />
    </Stack>
  );
}

/** Manual idle sweep: preview first (dry run), then sweep. */
export function ReaperPane({
  bounds,
  onSwept,
}: {
  bounds: SandboxReaperBounds;
  onSwept: () => Promise<unknown>;
}) {
  const t = useTranslations("sandboxes");
  const [hours, setHours] = useState(defaultIdleHours(bounds));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SandboxReapResponse | null>(null);
  const [error, setError] = useState<unknown>(undefined);
  const minutes = idleMinutes(hours, bounds);

  const preview = async () => {
    if (minutes === null) return;
    setBusy(true);
    setError(undefined);
    await reapSandboxes(minutes, true)
      .then(setResult)
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  };

  const sweep = async () => {
    if (minutes === null) return;
    const done = await reapSandboxes(minutes, false);
    setResult(done);
    await onSwept();
  };

  return (
    <Pane
      title={t("reaper.title")}
      description={t("reaper.description")}
      pad={16}
    >
      <Stack gap={14}>
        <Row gap={12} align="end">
          <Field
            label={t("reaper.idle_label")}
            error={
              minutes === null
                ? t("reaper.bounds", {
                    min: bounds.min_idle_minutes / 60,
                    max: bounds.max_idle_minutes / 60,
                  })
                : undefined
            }
          >
            <TextInput
              type="number"
              className="w-140"
              min={bounds.min_idle_minutes / 60}
              max={bounds.max_idle_minutes / 60}
              step="any"
              value={hours}
              invalid={minutes === null}
              onChange={(event) => {
                setHours(event.target.value);
                setResult(null);
              }}
            />
          </Field>
          <Button
            size={32}
            loading={busy}
            disabled={minutes === null}
            onClick={() => void preview()}
          >
            {t("reaper.preview")}
          </Button>
          <ConfirmAction
            level={2}
            tone="down"
            title={t("reaper.sweep_title")}
            confirmLabel={t("reaper.sweep_confirm")}
            acknowledgeLabel={t("reaper.sweep_acknowledge")}
            onConfirm={sweep}
            trigger={({ start }) => (
              <Button
                size={32}
                variant="danger"
                disabled={minutes === null || busy}
                onClick={start}
              >
                {t("reaper.sweep")}
              </Button>
            )}
          >
            <span className="text-14 leading-[1.5] text-text">
              {t("reaper.sweep_text", { hours })}
            </span>
          </ConfirmAction>
        </Row>
        <Hint>{t("reaper.hint")}</Hint>
        {error != null && (
          <CodedError
            error={error}
            codes={{ "sandbox_admin.invalid_idle": t("reaper.error_idle") }}
          />
        )}
        {result && <ReapResult result={result} />}
      </Stack>
    </Pane>
  );
}
