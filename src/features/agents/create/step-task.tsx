"use client";

import { useTranslations } from "next-intl";

import {
  Field,
  Hint,
  Pane,
  Segmented,
  Stack,
  TextArea,
  TextInput,
} from "@/components/ui";

import { type Tone, TONES } from "./create-logic";

const NAME_MAX = 120;

export function StepTask({
  name,
  task,
  tone,
  hasTemplateTone,
  onName,
  onTask,
  onTone,
}: {
  name: string;
  task: string;
  tone: Tone;
  hasTemplateTone: boolean;
  onName: (value: string) => void;
  onTask: (value: string) => void;
  onTone: (value: Tone) => void;
}) {
  const t = useTranslations("agent_create");
  const tones: readonly Tone[] = hasTemplateTone
    ? ["template", ...TONES]
    : TONES;
  const shown = name.trim() || t("task.unnamed");
  return (
    <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] items-start gap-24 max-[1099px]:grid-cols-1">
      <Stack gap={20}>
        <Field label={t("task.name")}>
          <TextInput
            value={name}
            maxLength={NAME_MAX}
            placeholder={t("task.name_placeholder")}
            onChange={(event) => onName(event.target.value)}
          />
        </Field>
        <Field label={t("task.task")} hint={t("task.task_hint")}>
          <TextArea
            rows={6}
            value={task}
            placeholder={t("task.task_placeholder")}
            onChange={(event) => onTask(event.target.value)}
          />
        </Field>
        <Stack gap={6}>
          <span className="text-13 font-medium text-meta">
            {t("task.tone")}
          </span>
          <Segmented
            fill
            aria-label={t("task.tone")}
            value={tone}
            options={tones.map((value) => ({
              value,
              label: t(`tone.${value}`),
            }))}
            onChange={onTone}
          />
        </Stack>
      </Stack>
      {tone !== "template" && (
        <Stack gap={10}>
          <span className="text-13 font-medium text-meta">
            {t("task.preview", { name: shown })}
          </span>
          <Pane>
            <span className="text-14 font-medium text-ink">{shown}</span>
            <span className="text-15 leading-[1.5] text-text">
              {t(`tone.${tone}_sample`, { name: shown })}
            </span>
          </Pane>
          <Hint>{t("task.preview_hint")}</Hint>
        </Stack>
      )}
    </div>
  );
}
