"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import {
  AxisMeter,
  AxisSlider,
  Divider,
  Field,
  Hint,
  Pane,
  Select,
  Stack,
  Status,
  TextArea,
  TextLink,
} from "@/components/ui";
import type { PersonaBaselineDto } from "@/lib/core/agent-identity";
import type { QualityConfig } from "@/lib/core/builder-types";
import {
  applyCulturePreset,
  CULTURE_PRESETS,
  diffCulturePreset,
} from "@/lib/core/culture-presets";
import {
  clampFacilitatorAxes,
  clampFacilitatorAxis,
  facilitatorAxisBound,
  facilitatorAxisDisplayValue,
} from "@/lib/core/facilitators";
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

/**
 * ADR 0217: a slider is a target level; an unset axis sits where the model
 * family sits by itself (`persona_baseline`), else at the scale middle.
 */
export function axisValue(
  persona: PersonaConfig,
  axis: PersonaAxisKey,
  bounded = false,
  baseline?: PersonaBaselineDto | null,
) {
  const value =
    persona.axes?.[axis] ?? baseline?.axes[axis] ?? PERSONA_AXIS_NEUTRAL;
  return bounded ? facilitatorAxisDisplayValue(axis, value) : value;
}

/** Server findings of a refused facilitator save, already localized. */
export type CharacterIssues = {
  axes: Partial<Record<PersonaAxisKey, string>>;
  instructions?: string;
  notes?: string;
};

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
  baseline,
  disabled,
  conflict,
  bounded,
  error,
  onChange,
}: {
  axis: PersonaAxisKey;
  persona: PersonaConfig;
  baseline?: PersonaBaselineDto | null;
  disabled: boolean;
  conflict: boolean;
  bounded: boolean;
  error?: string;
  onChange: (axis: PersonaAxisKey, value: number) => void;
}) {
  const t = useTranslations("agents");
  const tDetail = useTranslations("agent_detail");
  const bound = bounded ? facilitatorAxisBound(axis) : null;
  const flag = error ? (
    <Status tone="down" size={12}>
      {error}
    </Status>
  ) : conflict ? (
    <Status tone="warn" size={12}>
      {t("character.conflict")}
    </Status>
  ) : bound ? (
    <span className="text-12 text-meta tabular-nums">
      {tDetail("facilitator.bounds.range", { min: bound.min, max: bound.max })}
    </span>
  ) : undefined;
  return (
    <div id={`axis-${axis}`} title={t(`persona.axes.${axis}.description`)}>
      <AxisSlider
        label={t(`axis.${axis}.label`)}
        low={t(`axis.${axis}.low`)}
        high={t(`axis.${axis}.high`)}
        value={axisValue(persona, axis, bounded, baseline)}
        // The fill starts at the model's own level: only that distance is
        // written into the prompt.
        origin={baseline?.axes[axis] ?? PERSONA_AXIS_NEUTRAL}
        disabled={disabled}
        warn={conflict || error !== undefined}
        flag={flag}
        onChange={(value) =>
          onChange(axis, bounded ? clampFacilitatorAxis(axis, value) : value)
        }
      />
    </div>
  );
}

export function CharacterEditor({
  persona,
  instructions,
  disabled,
  byAxis,
  facilitator = false,
  issues,
  baseline,
  onPersona: emitPersona,
  onInstructions,
}: {
  persona: PersonaConfig;
  /** ADR 0217 — the natural level of the agent's model family. */
  baseline?: PersonaBaselineDto | null;
  instructions: string;
  disabled: boolean;
  byAxis: ReadonlyMap<PersonaAxisKey, PersonaConflictWarning>;
  /** #2066 — keep every axis inside the neutrality contract's bounds. */
  facilitator?: boolean;
  issues?: CharacterIssues;
  onPersona: (next: PersonaConfig) => void;
  onInstructions: (next: string) => void;
}) {
  const t = useTranslations("agents");
  const tDetail = useTranslations("agent_detail");
  const [culture, setCulture] = useState("");
  const [fineOpen, setFineOpen] = useState(false);

  // Archetypes and culture presets move many axes at once; a facilitator gets
  // the result pulled into its bounds rather than a save that is refused.
  function onPersona(next: PersonaConfig) {
    emitPersona(
      facilitator ? { ...next, axes: clampFacilitatorAxes(next.axes) } : next,
    );
  }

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
          {facilitator && <Hint>{tDetail("facilitator.bounds.note")}</Hint>}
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
          {baseline && (
            <Hint>
              {t("character.baseline_hint", { family: baseline.family })}
            </Hint>
          )}
          <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-26">
            {CORE_PERSONA_AXES.map((axis) => (
              <Axis
                key={axis}
                axis={axis}
                persona={persona}
                baseline={baseline}
                disabled={disabled}
                conflict={byAxis.has(axis)}
                bounded={facilitator}
                error={issues?.axes[axis]}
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
                  baseline={baseline}
                  disabled={disabled}
                  conflict={byAxis.has(axis)}
                  bounded={facilitator}
                  error={issues?.axes[axis]}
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
            hint={
              facilitator
                ? tDetail("facilitator.identity.instructions_hint")
                : t("character.instructions_hint")
            }
            error={issues?.instructions}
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
            error={issues?.notes}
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
  facilitator = false,
  baseline,
}: {
  facilitator?: boolean;
  baseline?: PersonaBaselineDto | null;
  persona: PersonaConfig;
  byAxis: ReadonlyMap<PersonaAxisKey, PersonaConflictWarning>;
}) {
  const t = useTranslations("agents");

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
            className="block w-full cursor-pointer rounded-menu border-0 bg-transparent p-0 text-left hover:bg-ink/5"
            onClick={() => jump(axis)}
          >
            <AxisMeter
              label={t(`axis.${axis}.short`)}
              value={axisValue(persona, axis, facilitator, baseline)}
              warn={byAxis.has(axis)}
            />
          </button>
        ))}
      </div>
    </Pane>
  );
}
