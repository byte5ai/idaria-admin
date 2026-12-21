"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Field,
  Modal,
  Stack,
  TextArea,
  TextInput,
} from "@/components/ui";
import { createSkill } from "@/lib/core/agent-builder";
import { ApiError } from "@/lib/core/api";

import { SkillError } from "./skill-error";

function slugOf(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function SkillCreateModal({
  takenSlugs,
  onClose,
  onCreated,
}: {
  takenSlugs: readonly string[];
  onClose: () => void;
  onCreated: (skillId: string) => Promise<void>;
}) {
  const t = useTranslations("skills");
  const tGlobal = useTranslations("global");
  const [name, setName] = useState("");
  const [typedSlug, setTypedSlug] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(undefined);
  const [conflicts, setConflicts] = useState<string[]>([]);

  const slug = typedSlug ?? slugOf(name);
  const taken = takenSlugs.includes(slug) || conflicts.includes(slug);
  const ready =
    name.trim().length > 0 && slugOf(slug) === slug && slug !== "" && !taken;

  const create = async () => {
    setBusy(true);
    setFailure(undefined);
    await createSkill({
      slug,
      name: name.trim(),
      description: description.trim() || null,
      body,
    })
      .then((skill) => onCreated(skill.id))
      .catch((cause: unknown) => {
        if (
          cause instanceof ApiError &&
          cause.status === 409 &&
          cause.code === "skill_slug_taken"
        ) {
          setConflicts((previous) => [...previous, slug]);
          return;
        }
        setFailure(cause);
      });
    setBusy(false);
  };

  return (
    <Modal
      open
      onClose={busy ? undefined : onClose}
      width={640}
      title={t("create.title")}
      description={t("create.description")}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {tGlobal("button.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!ready || busy}
            onClick={() => void create()}
          >
            {t("button.create_confirm")}
          </Button>
        </>
      }
    >
      <Stack gap={14}>
        <Field label={t("field.name")} required>
          <TextInput
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field
          label={t("field.slug")}
          required
          hint={t("create.slug_hint")}
          error={taken ? t("create.slug_taken") : undefined}
        >
          <TextInput
            mono
            invalid={taken}
            value={slug}
            onChange={(event) => setTypedSlug(event.target.value)}
          />
        </Field>
        <Field label={t("field.description")}>
          <TextInput
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        <Field label={t("field.body")}>
          <TextArea
            editor
            spellCheck={false}
            value={body}
            onChange={(event) => setBody(event.target.value)}
          />
        </Field>
        {failure !== undefined && (
          <SkillError error={failure} what={t("create.failed")} />
        )}
      </Stack>
    </Modal>
  );
}
