"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ErrorBlock,
  Field,
  Hint,
  Modal,
  Stack,
  TextInput,
} from "@/components/ui";
import { type AdminUser, ApiError, createAdminUser } from "@/lib/core/api";

import { EMAIL_PATTERN, passwordError } from "./user-text";

export type CreateUserModalProps = {
  onClose: () => void;
  onCreated: (user: AdminUser) => void;
};

export function CreateUserModal({ onClose, onCreated }: CreateUserModalProps) {
  const t = useTranslations("users");
  const tGlobal = useTranslations("global");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordProblem, setPasswordProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);

  const validate = () => {
    const mail = email.trim();
    const mailProblem = !mail
      ? t("validation.email_required")
      : EMAIL_PATTERN.test(mail)
        ? null
        : t("validation.email_invalid");
    const passProblem = passwordError(password, t);
    setEmailError(mailProblem);
    setPasswordProblem(passProblem);
    return mailProblem === null && passProblem === null;
  };

  const mapError = (cause: unknown) => {
    const code = cause instanceof ApiError ? cause.code : null;
    if (code === "admin_users.email_in_use") {
      setEmailError(t("validation.email_in_use"));
    } else if (code === "admin_users.invalid_email") {
      setEmailError(t("validation.email_invalid"));
    } else if (code === "admin_users.password_too_short") {
      setPasswordProblem(t("validation.password_short"));
    } else if (code === "admin_users.password_too_long") {
      setPasswordProblem(t("validation.password_long"));
    } else {
      setError(cause);
    }
  };

  const submit = async () => {
    setError(undefined);
    if (!validate()) return;
    setBusy(true);
    await createAdminUser({
      email: email.trim(),
      password,
      ...(displayName.trim() ? { display_name: displayName.trim() } : {}),
    })
      .then((result) => {
        onCreated(result.user);
        return result;
      })
      .catch(mapError);
    setBusy(false);
  };

  return (
    <Modal
      open
      width={440}
      title={t("create.title")}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {tGlobal("button.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            onClick={() => void submit()}
          >
            {t("create.submit")}
          </Button>
        </>
      }
    >
      <Stack>
        <Hint>{t("create.text")}</Hint>
        <Field
          label={t("field.email")}
          required
          error={emailError ?? undefined}
        >
          <TextInput
            type="email"
            autoComplete="off"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <Field label={t("field.display_name")}>
          <TextInput
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
          />
        </Field>
        <Field
          label={t("field.password")}
          required
          hint={t("field.password_hint")}
          error={passwordProblem ?? undefined}
        >
          <TextInput
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        {error != null && <ErrorBlock error={error} />}
      </Stack>
    </Modal>
  );
}
