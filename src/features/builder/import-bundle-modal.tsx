"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Checkbox,
  DropZone,
  ErrorBlock,
  Hint,
  InlineNotice,
  Modal,
  Mono,
  Stack,
} from "@/components/ui";
import { ApiError, importProfileBundle } from "@/lib/core/api";
import type { ImportBundleSuccess } from "@/lib/core/profile-types";

function conflictAssets(error: unknown): string[] | null {
  if (!(error instanceof ApiError) || error.code !== "bundle.import_conflict") {
    return null;
  }
  const body = JSON.parse(error.body) as { diverged_assets?: string[] };
  return body.diverged_assets ?? [];
}

export function ImportBundleModal({
  open,
  onClose,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  onImported: (result: ImportBundleSuccess) => void;
}) {
  const t = useTranslations("builder");
  const [file, setFile] = useState<File | null>(null);
  const [notZip, setNotZip] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);
  const [overwrite, setOverwrite] = useState(false);

  const close = () => {
    setFile(null);
    setNotZip(false);
    setError(undefined);
    setOverwrite(false);
    onClose();
  };

  const pick = (picked: File) => {
    setError(undefined);
    setOverwrite(false);
    const zip = picked.name.toLowerCase().endsWith(".zip");
    setNotZip(!zip);
    setFile(zip ? picked : null);
  };

  const submit = async () => {
    if (!file) return;
    setBusy(true);
    setError(undefined);
    await importProfileBundle(file, { overwrite })
      .then((result) => {
        close();
        onImported(result);
        return result;
      })
      .catch((cause: unknown) => setError(cause))
      .finally(() => setBusy(false));
  };

  const conflict = conflictAssets(error);

  return (
    <Modal
      open={open}
      onClose={busy ? undefined : close}
      title={t("import.title")}
      description={t("import.description")}
      width={520}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={close}>
            {t("button.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!file || (conflict !== null && !overwrite)}
            onClick={() => void submit()}
          >
            {t("button.import")}
          </Button>
        </>
      }
    >
      <Stack>
        <DropZone
          label={file ? file.name : t("import.drop")}
          hint={
            file
              ? t("import.size", { size: Math.round(file.size / 1024) })
              : t("import.drop_hint")
          }
          accept=".zip,application/zip"
          disabled={busy}
          onFile={pick}
        />
        {notZip && (
          <span className="text-13 text-status-danger">
            {t("import.not_zip")}
          </span>
        )}
        {conflict !== null ? (
          <>
            <InlineNotice tone="warn" title={t("import.conflict_title")}>
              <Stack gap={4}>
                {conflict.map((asset) => (
                  <Mono key={asset} size={12} color="text">
                    {asset}
                  </Mono>
                ))}
              </Stack>
            </InlineNotice>
            <Checkbox
              label={t("import.overwrite")}
              checked={overwrite}
              disabled={busy}
              onChange={(event) => setOverwrite(event.target.checked)}
            />
            <Hint>{t("import.overwrite_hint")}</Hint>
          </>
        ) : (
          Boolean(error) && <ErrorBlock error={error} />
        )}
      </Stack>
    </Modal>
  );
}
