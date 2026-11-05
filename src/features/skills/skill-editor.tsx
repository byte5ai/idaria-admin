"use client";

import { useTranslations } from "next-intl";

import {
  Button,
  Field,
  Hint,
  InlineNotice,
  Pane,
  Row,
  Stack,
  TextArea,
  TextInput,
  TextLink,
} from "@/components/ui";
import type { SkillNode } from "@/lib/core/agent-builder";

export type SkillForm = { name: string; description: string; body: string };

export function SkillEditor({
  skill,
  fork,
  form,
  dirty,
  acknowledged,
  saving,
  onChange,
  onSave,
  onOpenFork,
}: {
  skill: SkillNode;
  fork?: SkillNode;
  form: SkillForm;
  dirty: boolean;
  acknowledged: boolean;
  saving: boolean;
  onChange: (form: SkillForm) => void;
  onSave: () => void;
  onOpenFork: (id: string) => void;
}) {
  const t = useTranslations("skills");
  const willFork = skill.source === "file";

  return (
    <Pane title={t("title.content")} pad={16} gap={12}>
      <Stack>
        {willFork && (
          <InlineNotice
            tone="info"
            icon="copy"
            title={t("editor.imported_title")}
          >
            {t("editor.imported_text")}
          </InlineNotice>
        )}
        {willFork && fork && (
          <InlineNotice
            tone="warn"
            title={t("editor.fork_exists_title", { slug: fork.slug })}
            actions={
              <TextLink onClick={() => onOpenFork(fork.id)}>
                {t("editor.fork_open")}
              </TextLink>
            }
          >
            {t("editor.fork_exists_text")}
          </InlineNotice>
        )}
        <Field label={t("field.name")}>
          <TextInput
            value={form.name}
            onChange={(event) =>
              onChange({ ...form, name: event.target.value })
            }
          />
        </Field>
        <Field label={t("field.description")}>
          <TextInput
            value={form.description}
            onChange={(event) =>
              onChange({ ...form, description: event.target.value })
            }
          />
        </Field>
        <TextArea
          editor
          aria-label={t("field.body")}
          spellCheck={false}
          value={form.body}
          onChange={(event) => onChange({ ...form, body: event.target.value })}
        />
        <Row gap={12}>
          <Button
            variant="primary"
            size={32}
            loading={saving}
            disabled={!form.name.trim() || (!willFork && !dirty)}
            onClick={onSave}
          >
            {willFork ? t("button.save_as_copy") : t("button.save")}
          </Button>
          {willFork && <Hint>{t("editor.fork_of", { slug: skill.slug })}</Hint>}
          {dirty && acknowledged && <Hint>{t("editor.receipt_expires")}</Hint>}
        </Row>
      </Stack>
    </Pane>
  );
}
