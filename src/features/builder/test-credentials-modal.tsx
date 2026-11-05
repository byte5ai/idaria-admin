"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ConfirmAction,
  ErrorBlock,
  Hint,
  Modal,
  Prose,
  Stack,
} from "@/components/ui";

import { CredentialFields } from "./credential-fields";
import { useShell } from "./shell-context";
import { useWorkspace } from "./workspace-context";

export function TestCredentialsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("builder");
  const { draft } = useWorkspace();
  const { secrets } = useShell();
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);
  const fields = draft.spec.setup_fields;

  const persistence =
    secrets.persistent === true
      ? t("credential.persistent")
      : secrets.persistent === false
        ? t("credential.ephemeral")
        : t("credential.unknown");

  const close = () => {
    setValues({});
    setError(undefined);
    onClose();
  };

  const apply = async () => {
    setBusy(true);
    setError(undefined);
    await secrets
      .save(values)
      .then(close)
      .catch((cause: unknown) => setError(cause))
      .finally(() => setBusy(false));
  };

  return (
    <Modal
      open={open}
      onClose={busy ? undefined : close}
      title={t("credential.title")}
      description={`${persistence} ${t("credential.not_for_production")}`}
      width={520}
      footer={
        <>
          <ConfirmAction
            level={1}
            title={t("credential.clear_title")}
            confirmLabel={t("credential.clear")}
            onConfirm={() => secrets.clear()}
            trigger={({ start, busy: clearing }) => (
              <Button
                variant="danger"
                disabled={busy || clearing || secrets.keys.length === 0}
                onClick={start}
              >
                {t("credential.clear")}
              </Button>
            )}
          >
            <Prose>{t("credential.clear_body")}</Prose>
          </ConfirmAction>
          <Button
            variant="primary"
            loading={busy}
            disabled={fields.length === 0}
            onClick={() => void apply()}
          >
            {t("button.apply")}
          </Button>
        </>
      }
    >
      <Stack>
        {fields.length === 0 ? (
          <Hint>{t("credential.no_fields")}</Hint>
        ) : (
          <CredentialFields
            fields={fields}
            buffered={secrets.keys}
            values={values}
            disabled={busy}
            onChange={(key, value) =>
              setValues((current) => ({ ...current, [key]: value }))
            }
          />
        )}
        {Boolean(error) && <ErrorBlock error={error} />}
      </Stack>
    </Modal>
  );
}
