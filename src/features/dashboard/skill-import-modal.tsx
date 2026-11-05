"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  DropZone,
  ErrorBlock,
  Field,
  Hint,
  InlineNotice,
  Modal,
  Stack,
  TextArea,
} from "@/components/ui";
import {
  importSkill,
  previewImportSkill,
  type SkillImportResult,
} from "@/lib/core/agent-builder";

export function SkillImportModal({
  onClose,
  onImported,
}: {
  onClose: () => void;
  onImported: (result: SkillImportResult) => void;
}) {
  const t = useTranslations("dashboard");
  const [raw, setRaw] = useState("");
  const [sourcePath, setSourcePath] = useState<string | undefined>(undefined);
  const [preview, setPreview] = useState<SkillImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);

  const pick = async (file: File) => {
    await file
      .text()
      .then((text) => {
        setRaw(text);
        setSourcePath(file.name);
        setPreview(null);
        setError(undefined);
        return text;
      })
      .catch((cause: unknown) => setError(cause));
  };

  const run = async (dry: boolean) => {
    setBusy(true);
    setError(undefined);
    const call = dry ? previewImportSkill : importSkill;
    await call({ raw, sourcePath })
      .then((result) => {
        if (dry) setPreview(result);
        else onImported(result);
        return result;
      })
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  };

  return (
    <Modal
      open
      onClose={busy ? undefined : onClose}
      width={620}
      title={t("skill.title")}
      description={t("skill.hint")}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {t("skill.cancel")}
          </Button>
          {preview ? (
            <Button
              variant="primary"
              loading={busy}
              onClick={() => void run(false)}
            >
              {t("skill.confirm")}
            </Button>
          ) : (
            <Button
              variant="primary"
              loading={busy}
              disabled={raw.trim().length === 0}
              onClick={() => void run(true)}
            >
              {t("skill.preview")}
            </Button>
          )}
        </>
      }
    >
      <Stack>
        <DropZone
          label={sourcePath ?? t("skill.drop")}
          hint={t("skill.drop_hint")}
          accept=".md,.txt,.json,text/markdown,text/plain,application/json"
          onFile={(file) => void pick(file)}
        />
        <Field label={t("skill.content")}>
          <TextArea
            mono
            rows={8}
            value={raw}
            placeholder={t("skill.placeholder")}
            onChange={(event) => {
              setRaw(event.target.value);
              setPreview(null);
            }}
          />
        </Field>
        {preview && (
          <Stack gap={6}>
            <span className="text-14 font-medium text-ink">
              {preview.skill.name}
            </span>
            {preview.skill.description && (
              <Hint>{preview.skill.description}</Hint>
            )}
            <Hint>{t(`skill.outcome_${preview.outcome}`)}</Hint>
          </Stack>
        )}
        {preview && (preview.unparsedFrontmatter?.length ?? 0) > 0 && (
          <InlineNotice tone="warn" title={t("skill.frontmatter_title")}>
            {t("skill.frontmatter_body")}
          </InlineNotice>
        )}
        {preview && preview.risks.length > 0 && (
          <InlineNotice tone="warn" title={t("skill.risks_title")}>
            {preview.risks
              .map((risk) => t(`skill.risk_${risk.code}`))
              .join(" · ")}
          </InlineNotice>
        )}
        {Boolean(error) && (
          <ErrorBlock error={error} what={t("skill.failed")} />
        )}
      </Stack>
    </Modal>
  );
}
