"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import {
  AxisMeter,
  AxisSlider,
  Divider,
  Field,
  Pane,
  Select,
  Stack,
  Status,
  TextArea,
  TextLink,
} from "@/components/ui";
import type { QualityConfig } from "@/lib/core/builder-types";
import {
  applyCulturePreset,
  CULTURE_PRESETS,
  diffCulturePreset,
} from "@/lib/core/culture-presets";
import {
  detectPersonaConflicts,
  type PersonaConflictWarning,
} from "@/lib/core/persona-conflicts";
import {
  getPersonaTemplate,
  PERSONA_TEMPLATES,
} from "@/lib/core/persona-templates";
import {
  ALL_PERSONA_AXES,
  CORE_PERSONA_AXES,
  EXTENDED_PERSONA_AXES,
  PERSONA_AXIS_NEUTRAL,
  PERSONA_CUSTOM_NOTES_MAX_LENGTH,
  type PersonaAxisKey,
  type PersonaConfig,
} from "@/lib/core/persona-types";

import { snakeKey } from "../shared/use-error-text";

const NO_TEMPLATE = "__none";

export const INSTRUCTIONS_MAX = 20000;

function axisValue(persona: PersonaConfig, axis: PersonaAxisKey) {
  return persona.axes?.[axis] ?? PERSONA_AXIS_NEUTRAL;
}

/** Axes a rule touches; the hard rule wins for the flag. */
export function usePersonaConflicts(
  quality: QualityConfig,
  persona: PersonaConfig,
) {
  return useMemo(() => {
    const warnings = detectPersonaConflicts(quality, persona);
    const byAxis = new Map<PersonaAxisKey, PersonaConflictWarning>();
    for (const warning of warnings) {
      for (const axis of warning.axes) {
        if (!axis.startsWith("persona.")) continue;
        const key = axis.slice("persona.".length) as PersonaAxisKey;
        const known = byAxis.get(key);
        if (!known || warning.severity === "hard") byAxis.set(key, warning);
      }
    }
    return { warnings, byAxis };
  }, [quality, persona]);
}

function Axis({
  axis,
  persona,
  disabled,
  conflict,
  onChange,
}: {
  axis: PersonaAxisKey;
  persona: PersonaConfig;
  disabled: boolean;
  conflict: boolean;
  onChange: (axis: PersonaAxisKey, value: number) => void;
}) {
  const t = useTranslations("orchestrators");
  return (
    <div id={`axis-${axis}`} title={t(`persona.axes.${axis}.description`)}>
      <AxisSlider
        label={t(`axis.${axis}.label`)}
        low={t(`axis.${axis}.low`)}
        high={t(`axis.${axis}.high`)}
        value={axisValue(persona, axis)}
        disabled={disabled}
        warn={conflict}
        flag={
          conflict ? (
            <Status tone="warn" size={12}>
              {t("character.conflict")}
            </Status>
          ) : undefined
        }
        onChange={(value) => onChange(axis, value)}
      />
    </div>
  );
}

export function CharacterEditor({
  persona,
  instructions,
  disabled,
  byAxis,
  onPersona,
  onInstructions,
}: {
  persona: PersonaConfig;
  instructions: string;
  disabled: boolean;
  byAxis: ReadonlyMap<PersonaAxisKey, PersonaConflictWarning>;
  onPersona: (next: PersonaConfig) => void;
  onInstructions: (next: string) => void;
}) {
  const t = useTranslations("orchestrators");
  const [culture, setCulture] = useState("");
  const [fineOpen, setFineOpen] = useState(false);

  const templateLabel = (id: string) =>
    t(`persona.gallery.templates.${snakeKey(id.replaceAll("-", "_"))}.label`);

  function setAxis(axis: PersonaAxisKey, value: number) {
    onPersona({ ...persona, axes: { ...(persona.axes ?? {}), [axis]: value } });
  }

  function chooseTemplate(id: string) {
    if (id === NO_TEMPLATE) {
      // Detaching keeps every value: only the label goes away.
      const next = { ...persona };
      delete next.template;
      onPersona(next);
      return;
    }
    const template = getPersonaTemplate(id);
    if (!template) return;
    onPersona({
      ...persona,
      template: id,
      axes: { ...template.axes, ...(persona.axes ?? {}) },
    });
  }

  const diff = culture ? diffCulturePreset(persona.axes, culture) : [];

  return (
    <>
      <Pane
        title={t("character.title")}
        description={t("character.description")}
        pad={20}
        gap={16}
      >
        <Stack>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-16">
            <Field
              label={t("character.template")}
              hint={
                persona.template
                  ? t("character.template_hint")
                  : t("identity.persona.template.none")
              }
            >
              <Select
                value={persona.template ?? NO_TEMPLATE}
                disabled={disabled}
                options={[
                  { value: NO_TEMPLATE, label: t("character.template_none") },
                  ...PERSONA_TEMPLATES.map((template) => ({
                    value: template.id,
                    label: templateLabel(template.id),
                    description: t(
                      `persona.gallery.templates.${template.id.replaceAll("-", "_")}.description`,
                    ),
                  })),
                ]}
                onChange={chooseTemplate}
              />
            </Field>
            <Field
              label={t("character.culture")}
              hint={
                !culture
                  ? t("identity.persona.culture.hint")
                  : diff.length === 0
                    ? t("persona.culture.no_change")
                    : t("character.culture_shift", {
                        count: diff.length,
                        axes: diff
                          .map((entry) => t(`axis.${entry.axis}.label`))
                          .join(", "),
                      })
              }
              aside={
                culture && diff.length > 0 ? (
                  <TextLink
                    disabled={disabled}
                    onClick={() =>
                      onPersona({
                        ...persona,
                        axes: applyCulturePreset(persona.axes, culture),
                      })
                    }
                  >
                    {t("persona.culture.apply")}
                  </TextLink>
                ) : undefined
              }
            >
              <Select
                value={culture}
                disabled={disabled}
                placeholder={t("character.culture_none")}
                options={CULTURE_PRESETS.map((preset) => ({
                  value: preset.id,
                  label: t(
                    `persona.culture.presets.${preset.id.replaceAll("-", "_")}.label`,
                  ),
                  description: t(
                    `persona.culture.presets.${preset.id.replaceAll("-", "_")}.description`,
                  ),
                }))}
                onChange={setCulture}
              />
            </Field>
          </div>
          <Divider />
          <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-26">
            {CORE_PERSONA_AXES.map((axis) => (
              <Axis
                key={axis}
                axis={axis}
                persona={persona}
                disabled={disabled}
                conflict={byAxis.has(axis)}
                onChange={setAxis}
              />
            ))}
          </div>
          <Divider />
          <details
            open={fineOpen}
            onToggle={(event) => setFineOpen(event.currentTarget.open)}
          >
            <summary className="cursor-pointer text-14 text-ink">
              {t("character.fine_tuning")}{" "}
              <span className="text-meta">
                {EXTENDED_PERSONA_AXES.map((axis) =>
                  t(`axis.${axis}.label`),
                ).join(", ")}
              </span>
            </summary>
            <div className="mt-16 grid grid-cols-[repeat(2,minmax(0,1fr))] gap-26">
              {EXTENDED_PERSONA_AXES.map((axis) => (
                <Axis
                  key={axis}
                  axis={axis}
                  persona={persona}
                  disabled={disabled}
                  conflict={byAxis.has(axis)}
                  onChange={setAxis}
                />
              ))}
            </div>
          </details>
        </Stack>
      </Pane>
      <Pane pad={20} gap={16}>
        <Stack>
          <Field
            label={t("character.instructions")}
            hint={t("character.instructions_hint")}
            aside={
              <span className="text-12 text-meta tabular-nums">
                {t("label.counter", {
                  used: instructions.length,
                  max: INSTRUCTIONS_MAX,
                })}
              </span>
            }
          >
            <TextArea
              rows={4}
              maxLength={INSTRUCTIONS_MAX}
              disabled={disabled}
              value={instructions}
              onChange={(event) => onInstructions(event.target.value)}
            />
          </Field>
          <Field
            label={t("character.notes")}
            hint={t("character.notes_hint")}
            aside={
              <span className="text-12 text-meta tabular-nums">
                {t("label.counter", {
                  used: (persona.custom_notes ?? "").length,
                  max: PERSONA_CUSTOM_NOTES_MAX_LENGTH,
                })}
              </span>
            }
          >
            <TextArea
              rows={2}
              maxLength={PERSONA_CUSTOM_NOTES_MAX_LENGTH}
              disabled={disabled}
              value={persona.custom_notes ?? ""}
              onChange={(event) => {
                const next = { ...persona };
                if (event.target.value) next.custom_notes = event.target.value;
                else delete next.custom_notes;
                onPersona(next);
              }}
            />
          </Field>
        </Stack>
      </Pane>
    </>
  );
}

/** All twelve values; choosing one jumps to its slider. */
export function PersonaOverview({
  persona,
  byAxis,
}: {
  persona: PersonaConfig;
  byAxis: ReadonlyMap<PersonaAxisKey, PersonaConflictWarning>;
}) {
  const t = useTranslations("orchestrators");

  function jump(axis: PersonaAxisKey) {
    const target = document.getElementById(`axis-${axis}`);
    const details = target?.closest("details");
    if (details) details.open = true;
    target?.scrollIntoView({ block: "center" });
    target?.querySelector<HTMLElement>('[role="slider"]')?.focus();
  }

  return (
    <Pane
      title={t("character.overview")}
      description={t("character.overview_hint")}
      pad={20}
      gap={16}
    >
      <div className="flex min-w-0 flex-col gap-9">
        {ALL_PERSONA_AXES.map((axis) => (
          <button
            key={axis}
            type="button"
            className="block w-full cursor-pointer border-0 bg-transparent p-0 text-left"
            onClick={() => jump(axis)}
          >
            <AxisMeter
              label={t(`axis.${axis}.short`)}
              value={axisValue(persona, axis)}
              warn={byAxis.has(axis)}
            />
          </button>
        ))}
      </div>
    </Pane>
  );
}
