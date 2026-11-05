"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ErrorBlock,
  Field,
  Modal,
  Stack,
  TextArea,
  TextInput,
} from "@/components/ui";
import { createOperatorAgent } from "@/lib/core/agents";
import { ApiError } from "@/lib/core/api";

import { errorCodeOf } from "../shared/use-error-text";

const SLUG = /^[a-z0-9][a-z0-9-]*$/;

export function CreateOrchestratorModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("orchestrators");
  const router = useRouter();
  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);

  const trimmedSlug = slug.trim();
  const slugInvalid =
    trimmedSlug.length > 0 &&
    (!SLUG.test(trimmedSlug) || trimmedSlug.length > 64);
  const ready =
    trimmedSlug.length > 0 && name.trim().length > 0 && !slugInvalid;

  async function submit() {
    setBusy(true);
    setError(undefined);
    const created = await createOperatorAgent({
      slug: trimmedSlug,
      name: name.trim(),
      ...(description.trim() ? { description: description.trim() } : {}),
      status: "enabled",
    })
      .then((result) => result)
      .catch((cause: unknown) => {
        setError(cause);
        return null;
      });
    setBusy(false);
    if (created) {
      router.push(`/agents/orchestrators/${encodeURIComponent(created.slug)}`);
    }
  }

  const code = errorCodeOf(error);
  // The store reports a taken slug as a plain 409 `config_validation`.
  const slugTaken =
    code === "agent_slug_taken" ||
    code === "slug_taken" ||
    code === "duplicate_slug" ||
    (code === "config_validation" &&
      error instanceof ApiError &&
      (error.serverMessage ?? "").includes("already exists"));

  return (
    <Modal
      open={open}
      onClose={busy ? undefined : onClose}
      title={t("create.title")}
      width={520}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t("button.cancel")}
          </Button>
          <Button
            variant="primary"
            onClick={() => void submit()}
            disabled={!ready}
            loading={busy}
          >
            {t("create.submit")}
          </Button>
        </>
      }
    >
      <Stack>
        <Field
          label={t("create.slug")}
          required
          hint={t("create.slug_hint")}
          error={
            slugInvalid
              ? t("create.slug_invalid")
              : slugTaken
                ? t("create.slug_taken")
                : undefined
          }
        >
          <TextInput
            mono
            value={slug}
            maxLength={64}
            onChange={(event) => setSlug(event.target.value)}
          />
        </Field>
        <Field label={t("create.name")} required>
          <TextInput
            value={name}
            maxLength={120}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label={t("create.description")} qualifier={t("label.optional")}>
          <TextArea
            rows={3}
            value={description}
            maxLength={2000}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        {error !== undefined && !slugTaken && <ErrorBlock error={error} />}
      </Stack>
    </Modal>
  );
}
