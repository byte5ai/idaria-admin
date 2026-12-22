"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ErrorBlock,
  Fact,
  FactGrid,
  Field,
  Hint,
  Modal,
  Mono,
  Select,
  type SelectOption,
  Stack,
  Switch,
} from "@/components/ui";
import { patchBuilderModel } from "@/lib/core/api";
import type {
  BuilderModelInfo,
  BuilderTemplateInfo,
} from "@/lib/core/builder-types";

import { useWorkspace } from "./workspace-context";

function modelOptions(
  models: readonly BuilderModelInfo[],
  current: string,
): { value: string; options: SelectOption[] } {
  const known = models.find(
    (model) => model.id === current || model.aliases.includes(current),
  );
  const value = known?.id ?? current;
  const sorted = [...models].sort((a, b) =>
    a.provider.localeCompare(b.provider),
  );
  const options: SelectOption[] = sorted.map((model) => ({
    value: model.id,
    label: model.label,
    description: model.provider,
  }));
  return {
    value,
    options: known
      ? options
      : [{ value, label: value, mono: true }, ...options],
  };
}

export function SettingsModal({
  open,
  onClose,
  models,
  templates,
  onToggleAutoFix,
}: {
  open: boolean;
  onClose: () => void;
  models: readonly BuilderModelInfo[];
  templates: readonly BuilderTemplateInfo[];
  onToggleAutoFix: () => void;
}) {
  const t = useTranslations("builder");
  const { draft, readOnly, applyDraft, patchSpec } = useWorkspace();
  const [error, setError] = useState<unknown>(undefined);

  const template = draft.spec.template ?? "agent-integration";
  const known = templates.some((item) => item.id === template);
  const templateOptions: SelectOption[] = [
    ...(known
      ? []
      : [
          {
            value: template,
            label: template,
            mono: true,
            description: t("settings.template_unknown"),
          },
        ]),
    ...templates.map((item) => ({
      value: item.id,
      label: item.id,
      mono: true,
      // The server's descriptions are English and written for developers.
      description: t.has(`settings.template_description.${item.id}`)
        ? t(`settings.template_description.${item.id}`)
        : item.description,
    })),
  ];

  const changeModel = async (
    patch: { codegenModel: string } | { previewModel: string },
  ) => {
    setError(undefined);
    await patchBuilderModel(draft.id, patch)
      .then((envelope) => {
        applyDraft(envelope.draft);
        return envelope;
      })
      .catch((cause: unknown) => setError(cause));
  };

  const changeTemplate = async (value: string) => {
    setError(undefined);
    await patchSpec([{ op: "replace", path: "/template", value }])
      .then(() => undefined)
      .catch((cause: unknown) => setError(cause));
  };

  const codegen = modelOptions(models, draft.codegenModel);
  const preview = modelOptions(models, draft.previewModel);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("settings.title")}
      width={520}
      footer={
        <Button variant="ghost" onClick={onClose}>
          {t("button.close")}
        </Button>
      }
    >
      <Stack gap={16}>
        <Field
          label={t("settings.template")}
          hint={t("settings.template_hint")}
        >
          <Select
            value={template}
            options={templateOptions}
            disabled={readOnly}
            onChange={(value) => void changeTemplate(value)}
          />
        </Field>
        <Field label={t("settings.codegen_model")}>
          <Select
            searchable
            value={codegen.value}
            options={codegen.options}
            disabled={readOnly}
            onChange={(codegenModel) => void changeModel({ codegenModel })}
          />
        </Field>
        <Field label={t("settings.preview_model")}>
          <Select
            searchable
            value={preview.value}
            options={preview.options}
            disabled={readOnly}
            onChange={(previewModel) => void changeModel({ previewModel })}
          />
        </Field>
        {readOnly && <Hint>{t("settings.read_only")}</Hint>}
        <Switch
          label={t("settings.auto_fix")}
          description={t("settings.auto_fix_hint")}
          checked={draft.spec.builder_settings?.auto_fix_enabled ?? false}
          disabled={readOnly}
          onChange={onToggleAutoFix}
        />
        <FactGrid columns={2}>
          <Fact label={t("settings.short_id")}>
            <Mono size={13} color="ink">
              {draft.id.slice(0, 8)}
            </Mono>
          </Fact>
        </FactGrid>
        {Boolean(error) && <ErrorBlock error={error} />}
      </Stack>
    </Modal>
  );
}
