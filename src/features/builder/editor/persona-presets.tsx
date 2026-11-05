"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Checkbox,
  Code,
  ConfirmAction,
  Field,
  Hint,
  Modal,
  Radio,
  RadioGroup,
  Row,
  Select,
  Stack,
} from "@/components/ui";
import { setPersonaConfig } from "@/lib/core/api";
import {
  applyCulturePreset,
  CULTURE_PRESETS,
  diffCulturePreset,
} from "@/lib/core/culture-presets";
import {
  PERSONA_TEMPLATES,
  type PersonaTemplate,
} from "@/lib/core/persona-templates";
import type { PersonaConfig } from "@/lib/core/persona-types";

import { useWorkspace } from "../workspace-context";
import { errorText, snakeKey } from "./shared";

const CUSTOM = "custom";

export function PersonaTemplateModal({
  persona,
  onApplied,
  onClose,
}: {
  persona: PersonaConfig;
  onApplied: (next: PersonaConfig) => void;
  onClose: () => void;
}) {
  const t = useTranslations("builder.editor");
  const { draft, applyDraft, patchSpec } = useWorkspace();
  const [picked, setPicked] = useState(CUSTOM);
  const [takeSkill, setTakeSkill] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selected: PersonaTemplate | undefined = PERSONA_TEMPLATES.find(
    (template) => template.id === picked,
  );

  const apply = async () => {
    if (!selected) return;
    setBusy(true);
    setError(null);
    // Template axes only fill axes that are still empty.
    const next: PersonaConfig = {
      ...persona,
      template: selected.id,
      axes: { ...selected.axes, ...(persona.axes ?? {}) },
    };
    await setPersonaConfig(draft.id, next)
      .then(async (response) => {
        applyDraft(response.draft);
        if (takeSkill && selected.suggested_skill) {
          await patchSpec([
            {
              op: "add",
              path: "/skill/role",
              value: selected.suggested_skill.role,
            },
            {
              op: "add",
              path: "/skill/tonality",
              value: selected.suggested_skill.tonality,
            },
          ]);
        }
        onApplied(next);
        onClose();
        return response;
      })
      .catch((err: unknown) => setError(errorText(err)));
    setBusy(false);
  };

  return (
    <Modal
      open
      width={640}
      onClose={busy ? undefined : onClose}
      title={t("template_persona.title")}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {t("button.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!selected}
            onClick={() => void apply()}
          >
            {t("template_persona.apply")}
          </Button>
        </>
      }
    >
      <Stack>
        <RadioGroup
          aria-label={t("template_persona.title")}
          value={picked}
          onChange={setPicked}
        >
          {PERSONA_TEMPLATES.map((template) => {
            const id = snakeKey(template.id);
            return (
              <Radio
                key={template.id}
                value={template.id}
                label={t(`persona_template.${id}.label`)}
                description={t(`persona_template.${id}.description`)}
              />
            );
          })}
          <Radio
            value={CUSTOM}
            label={t("template_persona.custom")}
            description={t("template_persona.custom_description")}
          />
        </RadioGroup>
        {selected?.suggested_skill && (
          <Checkbox
            label={t("template_persona.take_skill", {
              role: selected.suggested_skill.role,
            })}
            checked={takeSkill}
            onChange={(event) => setTakeSkill(event.target.checked)}
          />
        )}
        <Hint>{t("template_persona.fill_hint")}</Hint>
        {error && (
          <span role="alert" className="text-13 text-status-danger">
            {error}
          </span>
        )}
      </Stack>
    </Modal>
  );
}

export function CulturePreset({
  persona,
  onApplied,
}: {
  persona: PersonaConfig;
  onApplied: (next: PersonaConfig) => void;
}) {
  const t = useTranslations("builder.editor");
  const { draft, applyDraft, readOnly } = useWorkspace();
  const [picked, setPicked] = useState("");
  const diff = picked ? diffCulturePreset(persona.axes, picked) : [];

  const apply = async () => {
    const next: PersonaConfig = {
      ...persona,
      axes: applyCulturePreset(persona.axes, picked),
    };
    const response = await setPersonaConfig(draft.id, next);
    applyDraft(response.draft);
    onApplied(next);
    setPicked("");
  };

  return (
    <Field
      label={t("culture.label")}
      hint={picked && diff.length === 0 ? t("culture.no_change") : undefined}
    >
      <Row gap={8} align="center">
        <Select
          value={picked}
          disabled={readOnly}
          placeholder={t("culture.pick")}
          className="min-w-0 flex-1"
          options={CULTURE_PRESETS.map((preset) => {
            const id = snakeKey(preset.id);
            return {
              value: preset.id,
              label: t(`culture_preset.${id}.label`),
              description: t(`culture_preset.${id}.description`),
            };
          })}
          onChange={setPicked}
        />
        <ConfirmAction
          level={1}
          confirmVariant="primary"
          title={t("culture.confirm_title")}
          confirmLabel={t("culture.apply")}
          onConfirm={apply}
          trigger={({ start }) => (
            <Button
              size={32}
              disabled={readOnly || diff.length === 0}
              onClick={start}
            >
              {t("culture.preview")}
            </Button>
          )}
        >
          <Stack gap={8}>
            <Hint>{t("culture.overwrite")}</Hint>
            <ul className="m-0 flex list-none flex-col gap-4 p-0">
              {diff.map((entry) => (
                <li
                  key={entry.axis}
                  className="flex items-center justify-between gap-12 text-14 text-text"
                >
                  {t(`persona_axis.${entry.axis}.label`)}
                  <Code color="text">
                    {`${entry.before ?? t("culture.unset")} → ${entry.after}`}
                  </Code>
                </li>
              ))}
            </ul>
          </Stack>
        </ConfirmAction>
      </Row>
    </Field>
  );
}
