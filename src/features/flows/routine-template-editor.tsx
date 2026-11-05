"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import {
  Button,
  ErrorBlock,
  Field,
  Hint,
  InlineNotice,
  Pane,
  Pre,
  Row,
  Stack,
  Status,
  TextArea,
} from "@/components/ui";
import {
  previewRoutineTemplate,
  type PreviewRoutineTemplateResponse,
  type RoutineDto,
  type RoutineOutputTemplateDto,
  setRoutineTemplate,
} from "@/lib/core/api";

import { safeJson } from "./api";

function objectFrom(text: string): Record<string, unknown> | null {
  if (!text.trim()) return {};
  const parsed = safeJson(text);
  return parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : null;
}

function jsonIssue(draft: string): string | null {
  const text = draft.trim();
  if (!text) return null;
  // The parser's own message is the useful hint here.
  try {
    JSON.parse(text);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

function PreviewOutput({ result }: { result: PreviewRoutineTemplateResponse }) {
  const t = useTranslations("routines");
  if (!result.ok) {
    return (
      <InlineNotice tone="warn" title={t("template.rejected")}>
        {result.reason}
      </InlineNotice>
    );
  }
  if (result.format === "markdown") {
    return (
      <Stack gap={6}>
        <Hint>
          {t("template.rendered_markdown", { count: result.text.length })}
        </Hint>
        <Pre>{result.text}</Pre>
      </Stack>
    );
  }
  return (
    <Stack gap={6}>
      <Hint>{t("template.rendered_card", { count: result.items.length })}</Hint>
      <Pre>{JSON.stringify(result.items, null, 2)}</Pre>
    </Stack>
  );
}

export function RoutineTemplateEditor({
  routine,
  onSaved,
}: {
  routine: RoutineDto;
  onSaved: () => void;
}) {
  const t = useTranslations("routines");
  const [stored, setStored] = useState(routine.outputTemplate);
  const persisted = useMemo(
    () => (stored ? JSON.stringify(stored, null, 2) : ""),
    [stored],
  );
  const [draft, setDraft] = useState(persisted);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState<unknown>(undefined);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [rawResults, setRawResults] = useState("{\n  \n}");
  const [slots, setSlots] = useState("{\n  \n}");
  const [previewing, setPreviewing] = useState(false);
  const [previewIssue, setPreviewIssue] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewRoutineTemplateResponse | null>(
    null,
  );

  const issue = jsonIssue(draft);
  const dirty = draft !== persisted;
  const template = stored;
  const parsed =
    !issue && draft.trim()
      ? (safeJson(draft) as Partial<RoutineOutputTemplateDto>)
      : null;
  const sectionCount = Array.isArray(parsed?.sections)
    ? parsed.sections.length
    : 0;

  const save = async () => {
    setSaving(true);
    setSaved(false);
    setFailure(undefined);
    const next = draft.trim()
      ? (safeJson(draft) as RoutineOutputTemplateDto)
      : null;
    await setRoutineTemplate(routine.id, next)
      .then((result) => {
        const { outputTemplate } = result.routine;
        setStored(outputTemplate);
        setDraft(outputTemplate ? JSON.stringify(outputTemplate, null, 2) : "");
        setSaved(true);
        onSaved();
        return result;
      })
      .catch((error: unknown) => setFailure(error));
    setSaving(false);
  };

  const runPreview = async () => {
    setPreviewIssue(null);
    setPreview(null);
    if (!draft.trim()) {
      setPreviewIssue(t("template.preview_no_template"));
      return;
    }
    if (issue) {
      setPreviewIssue(t("template.json_broken", { message: issue }));
      return;
    }
    const rawToolResults = objectFrom(rawResults);
    if (rawToolResults === null) {
      setPreviewIssue(t("template.raw_not_object"));
      return;
    }
    const slotValues = objectFrom(slots);
    if (slotValues === null) {
      setPreviewIssue(t("template.slots_not_object"));
      return;
    }
    setPreviewing(true);
    await previewRoutineTemplate({
      template: safeJson(draft) as RoutineOutputTemplateDto,
      rawToolResults,
      slots: slotValues as Record<string, string>,
    })
      .then((result) => {
        setPreview(result);
        return result;
      })
      .catch((error: unknown) => setFailure(error));
    setPreviewing(false);
  };

  return (
    <Pane title={t("template.title")} pad={16} gap={12}>
      <Stack>
        <Row gap={12}>
          {template ? (
            <Status tone="ok">
              {t("template.active", { format: template.format })}
            </Status>
          ) : (
            <Status tone="rest">{t("template.legacy")}</Status>
          )}
          {issue ? (
            <Hint>{t("template.json_invalid")}</Hint>
          ) : draft.trim() ? (
            <Hint>{t("template.json_valid", { count: sectionCount })}</Hint>
          ) : null}
        </Row>
        <Field
          error={
            issue ? t("template.json_syntax", { message: issue }) : undefined
          }
        >
          <TextArea
            editor
            spellCheck={false}
            aria-label={t("template.title")}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              setSaved(false);
            }}
          />
        </Field>
        <Row gap={8}>
          <Button size={32} onClick={() => setPreviewOpen(!previewOpen)}>
            {t("template.preview")}
          </Button>
          <Button
            size={32}
            variant="primary"
            loading={saving}
            disabled={saving || issue !== null || !dirty}
            onClick={() => void save()}
          >
            {t("template.save")}
          </Button>
          {dirty && (
            <Button
              size={32}
              variant="ghost"
              disabled={saving}
              onClick={() => {
                setDraft(persisted);
                setSaved(false);
                setFailure(undefined);
              }}
            >
              {t("template.discard")}
            </Button>
          )}
          <Button
            size={32}
            variant="ghost"
            disabled={saving || !draft.trim()}
            onClick={() => {
              setDraft("");
              setSaved(false);
            }}
          >
            {t("template.clear")}
          </Button>
          <Hint>{t("template.clear_hint")}</Hint>
        </Row>
        {saved && <Status tone="ok">{t("template.saved")}</Status>}
        {failure !== undefined && <ErrorBlock error={failure} />}
        {previewOpen && (
          <Stack>
            <Hint>{t("template.preview_hint")}</Hint>
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-12">
              <Field label={t("template.preview_raw")}>
                <TextArea
                  mono
                  rows={6}
                  spellCheck={false}
                  value={rawResults}
                  onChange={(event) => setRawResults(event.target.value)}
                />
              </Field>
              <Field label={t("template.preview_slots")}>
                <TextArea
                  mono
                  rows={6}
                  spellCheck={false}
                  value={slots}
                  onChange={(event) => setSlots(event.target.value)}
                />
              </Field>
            </div>
            <div>
              <Button
                size={32}
                loading={previewing}
                disabled={previewing}
                onClick={() => void runPreview()}
              >
                {t("template.preview_run")}
              </Button>
            </div>
            {previewIssue && <InlineNotice tone="warn" title={previewIssue} />}
            {preview && <PreviewOutput result={preview} />}
          </Stack>
        )}
      </Stack>
    </Pane>
  );
}
