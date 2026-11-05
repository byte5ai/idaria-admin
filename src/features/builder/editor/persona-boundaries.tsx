"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Checkbox,
  Field,
  Hint,
  InlineNotice,
  Row,
  Stack,
  TextArea,
} from "@/components/ui";
import { setQualityConfig } from "@/lib/core/api";
import {
  BOUNDARY_PRESETS,
  type BoundaryCategory,
  findUnknownBoundaryPresets,
} from "@/lib/core/boundary-presets";

import { useWorkspace } from "../workspace-context";
import { SaveStatus, snakeKey, useSaveState } from "./shared";

const CATEGORIES: readonly BoundaryCategory[] = [
  "data",
  "scope",
  "authority",
  "communication",
];

function splitLines(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/** Saved on its own, independent of the persona. */
export function PersonaBoundaries() {
  const t = useTranslations("builder.editor");
  const { draft, applyDraft, readOnly } = useWorkspace();
  const quality = draft.spec.quality;
  const [presets, setPresets] = useState<readonly string[]>(
    quality?.boundaries?.presets ?? [],
  );
  const [custom, setCustom] = useState(
    (quality?.boundaries?.custom ?? []).join("\n"),
  );
  const save = useSaveState();
  const unknown = findUnknownBoundaryPresets(presets);

  const toggle = (id: string, on: boolean) =>
    setPresets((current) =>
      on ? [...current, id] : current.filter((entry) => entry !== id),
    );

  const submit = () =>
    void save.track(async () => {
      const response = await setQualityConfig(draft.id, {
        ...quality,
        boundaries: { presets: [...presets], custom: splitLines(custom) },
      });
      applyDraft(response.draft);
    });

  return (
    <Stack>
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-8">
        <span className="text-13 font-medium text-meta">
          {t("boundary.title")}
        </span>
        <Hint>{t("boundary.selected", { count: presets.length })}</Hint>
      </div>
      <Hint>{t("boundary.stack_note")}</Hint>
      {unknown.length > 0 && (
        <InlineNotice tone="warn" title={t("boundary.unknown_title")}>
          {t("boundary.unknown", { ids: unknown.join(", ") })}
        </InlineNotice>
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] items-start gap-16">
        {CATEGORIES.map((category) => (
          <Stack key={category} gap={8}>
            <span className="text-13 font-medium text-meta">
              {t(`boundary.category_${category}`)}
            </span>
            {BOUNDARY_PRESETS.filter(
              (preset) => preset.category === category,
            ).map((preset) => (
              <Checkbox
                key={preset.id}
                label={t(`boundary_preset.${snakeKey(preset.id)}`)}
                checked={presets.includes(preset.id)}
                disabled={readOnly}
                onChange={(event) => toggle(preset.id, event.target.checked)}
              />
            ))}
          </Stack>
        ))}
      </div>
      <Field label={t("boundary.custom")} hint={t("boundary.custom_hint")}>
        <TextArea
          rows={3}
          value={custom}
          disabled={readOnly}
          onChange={(event) => setCustom(event.target.value)}
        />
      </Field>
      <Row gap={12}>
        <Button
          size={32}
          disabled={readOnly}
          loading={save.state.kind === "saving"}
          onClick={submit}
        >
          {t("boundary.save")}
        </Button>
        <SaveStatus state={save.state} />
      </Row>
    </Stack>
  );
}
