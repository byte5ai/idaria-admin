"use client";

import { useTranslations } from "next-intl";
import { useMemo, useRef, useState } from "react";

import {
  AxisSlider,
  Button,
  Divider,
  Field,
  Hint,
  InlineNotice,
  Pane,
  Row,
  Stack,
  Status,
  TextArea,
  TextInput,
} from "@/components/ui";
import { setPersonaConfig } from "@/lib/core/api";
import { detectPersonaConflicts } from "@/lib/core/persona-conflicts";
import {
  CORE_PERSONA_AXES,
  EXTENDED_PERSONA_AXES,
  PERSONA_AXIS_NEUTRAL,
  PERSONA_CUSTOM_NOTES_MAX_LENGTH,
  type PersonaAxisKey,
  type PersonaConfig,
} from "@/lib/core/persona-types";

import { useWorkspace } from "../workspace-context";
import { PersonaBoundaries } from "./persona-boundaries";
import { CulturePreset, PersonaTemplateModal } from "./persona-presets";
import { PersonaPrompt } from "./persona-prompt";
import { PersonaQuality } from "./persona-quality";
import { PersonaRadar } from "./persona-radar";
import { Disclosure, SaveStatus, snakeKey, useSaveState } from "./shared";

const AXIS_GRID =
  "grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] items-start gap-x-24 gap-y-16";

/** The server may return keys in another order. */
function fingerprint(persona: PersonaConfig | undefined): string {
  return JSON.stringify([
    persona?.template ?? "",
    Object.entries(persona?.axes ?? {}).sort(([a], [b]) => a.localeCompare(b)),
    persona?.custom_notes ?? "",
  ]);
}

/** Empty fields are left out, as the server stores them. */
function cleaned(persona: PersonaConfig): PersonaConfig {
  const next: PersonaConfig = {};
  if (persona.template) next.template = persona.template;
  if (persona.custom_notes) next.custom_notes = persona.custom_notes;
  if (persona.axes && Object.keys(persona.axes).length > 0) {
    next.axes = persona.axes;
  }
  return next;
}

export function PersonaSection() {
  const t = useTranslations("builder.editor");
  const { draft, applyDraft, readOnly } = useWorkspace();
  const saved = draft.spec.persona;
  const quality = draft.spec.quality;
  const [persona, setPersona] = useState<PersonaConfig>(saved ?? {});
  const [extendedOpen, setExtendedOpen] = useState(false);
  const [gallery, setGallery] = useState(false);
  const [dismissed, setDismissed] = useState<readonly string[]>([]);
  const axisRefs = useRef(new Map<PersonaAxisKey, HTMLDivElement>());
  const save = useSaveState();

  // A saved persona from elsewhere replaces the form while it is clean.
  const [seen, setSeen] = useState(saved);
  if (fingerprint(seen) !== fingerprint(saved)) {
    setSeen(saved);
    if (fingerprint(persona) === fingerprint(seen)) setPersona(saved ?? {});
  }

  const dirty = fingerprint(persona) !== fingerprint(saved);
  const warnings = useMemo(
    () => detectPersonaConflicts(quality, persona),
    [quality, persona],
  );
  const visible = warnings.filter((entry) => !dismissed.includes(entry.id));

  const warningFor = (axis: PersonaAxisKey) =>
    warnings.find((entry) => entry.axes.includes(`persona.${axis}`));

  const setAxis = (axis: PersonaAxisKey, value: number) =>
    setPersona((current) => ({
      ...current,
      axes: { ...(current.axes ?? {}), [axis]: value },
    }));

  const jumpTo = (axis: PersonaAxisKey) => {
    if ((EXTENDED_PERSONA_AXES as readonly string[]).includes(axis)) {
      setExtendedOpen(true);
    }
    window.requestAnimationFrame(() => {
      axisRefs.current
        .get(axis)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  const submit = () =>
    void save.track(async () => {
      const response = await setPersonaConfig(draft.id, cleaned(persona));
      applyDraft(response.draft);
    });

  const slider = (axis: PersonaAxisKey) => {
    const warning = warningFor(axis);
    return (
      <div
        key={axis}
        className="flex min-w-0 flex-col gap-6"
        ref={(element) => {
          if (element) axisRefs.current.set(axis, element);
          else axisRefs.current.delete(axis);
        }}
      >
        <AxisSlider
          label={t(`persona_axis.${axis}.label`)}
          low={t(`persona_axis.${axis}.low`)}
          high={t(`persona_axis.${axis}.high`)}
          value={persona.axes?.[axis] ?? PERSONA_AXIS_NEUTRAL}
          origin={PERSONA_AXIS_NEUTRAL}
          warn={Boolean(warning)}
          flag={
            warning ? (
              <Status tone="warn" size={12}>
                {t("persona.conflict")}
              </Status>
            ) : undefined
          }
          disabled={readOnly}
          onChange={(value) => setAxis(axis, value)}
        />
        <Hint>{t(`persona_axis.${axis}.description`)}</Hint>
      </div>
    );
  };

  return (
    <Stack gap={16}>
      {visible.map((warning) => (
        <InlineNotice
          key={warning.id}
          tone={warning.severity === "hard" ? "down" : "warn"}
          title={
            warning.severity === "hard"
              ? t("persona.conflict_hard")
              : t("persona.conflict_soft")
          }
          onDismiss={() => setDismissed((list) => [...list, warning.id])}
          dismissLabel={t("persona.conflict_dismiss")}
        >
          {t(`persona_conflict.${snakeKey(warning.messageKey)}`)}
        </InlineNotice>
      ))}
      <Pane pad={16}>
        <PersonaQuality />
      </Pane>
      <Pane
        pad={16}
        title={t("persona.title")}
        description={
          persona.template
            ? persona.axes && Object.keys(persona.axes).length > 0
              ? t("persona.template_adjusted", { template: persona.template })
              : t("persona.template_plain", { template: persona.template })
            : t("persona.template_none")
        }
        actions={
          <Button
            size={32}
            disabled={readOnly}
            onClick={() => setGallery(true)}
          >
            {t("persona.apply_template")}
          </Button>
        }
      >
        <Stack gap={16}>
          <CulturePreset persona={persona} onApplied={setPersona} />
          <Stack gap={8}>
            <Hint>{t("persona.radar_hint")}</Hint>
            <PersonaRadar axes={persona.axes ?? {}} onAxis={jumpTo} />
          </Stack>
          <Field label={t("persona.template_name")}>
            <TextInput
              value={persona.template ?? ""}
              disabled={readOnly}
              onChange={(event) =>
                setPersona((current) => ({
                  ...current,
                  template: event.target.value || undefined,
                }))
              }
            />
          </Field>
          <div className={AXIS_GRID}>{CORE_PERSONA_AXES.map(slider)}</div>
          <Disclosure
            label={t("persona.extended", {
              count: EXTENDED_PERSONA_AXES.length,
            })}
            open={extendedOpen}
            onOpenChange={setExtendedOpen}
          >
            <div className={AXIS_GRID}>{EXTENDED_PERSONA_AXES.map(slider)}</div>
          </Disclosure>
          <Field
            label={t("persona.notes")}
            hint={`${(persona.custom_notes ?? "").length} / ${PERSONA_CUSTOM_NOTES_MAX_LENGTH}`}
          >
            <TextArea
              rows={3}
              maxLength={PERSONA_CUSTOM_NOTES_MAX_LENGTH}
              value={persona.custom_notes ?? ""}
              disabled={readOnly}
              onChange={(event) =>
                setPersona((current) => ({
                  ...current,
                  custom_notes: event.target.value || undefined,
                }))
              }
            />
          </Field>
          <Row gap={12}>
            <Button
              variant="primary"
              size={32}
              disabled={!dirty || readOnly}
              loading={save.state.kind === "saving"}
              onClick={submit}
            >
              {t("persona.save")}
            </Button>
            <Button
              variant="ghost"
              size={32}
              disabled={!dirty || readOnly}
              onClick={() => setPersona(saved ?? {})}
            >
              {t("persona.reset")}
            </Button>
            <SaveStatus
              state={save.state}
              idle={dirty ? t("persona.unsaved") : undefined}
            />
          </Row>
          <Divider />
          <PersonaBoundaries />
        </Stack>
      </Pane>
      <Pane pad={16}>
        <PersonaPrompt />
      </Pane>
      {gallery && (
        <PersonaTemplateModal
          persona={persona}
          onApplied={setPersona}
          onClose={() => setGallery(false)}
        />
      )}
    </Stack>
  );
}
