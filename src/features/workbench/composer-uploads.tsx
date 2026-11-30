"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRef } from "react";

import { IconButton, Status } from "@/components/ui";
import type { MessageUpload } from "@/lib/core/chat-sessions";
import {
  CHAT_UPLOAD_ACCEPT,
  CHAT_UPLOAD_MAX_BYTES,
  type ComposerUpload,
} from "@/lib/core/chat-uploads";

import { useFileSize } from "./attachments";
import { UPLOAD_ERROR_KEY } from "./chat-send";

const BYTES_PER_MB = 1024 * 1024;

/** #2336 — opens the file picker; the files upload at once. */
export function AttachButton({
  disabled,
  onFiles,
}: {
  disabled: boolean;
  onFiles: (files: File[]) => void;
}) {
  const t = useTranslations("workbench");
  const format = useFormatter();
  const input = useRef<HTMLInputElement>(null);
  const maxMb = format.number(CHAT_UPLOAD_MAX_BYTES / BYTES_PER_MB, {
    maximumFractionDigits: 0,
  });
  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        accept={CHAT_UPLOAD_ACCEPT}
        tabIndex={-1}
        aria-hidden
        className="sr-only"
        onChange={(event) => {
          onFiles(Array.from(event.target.files ?? []));
          // The same file can be attached again after removing it.
          event.target.value = "";
        }}
      />
      <span title={t("upload.attach_hint", { maxMb })} className="inline-flex">
        <IconButton
          icon="upload"
          label={t("upload.attach")}
          disabled={disabled}
          onClick={() => input.current?.click()}
        />
      </span>
    </>
  );
}

function UploadState({ upload }: { upload: ComposerUpload }) {
  const t = useTranslations("workbench");
  const fileSize = useFileSize();
  if (upload.status === "error") {
    return (
      <Status tone="down" size={12}>
        {t(`upload.error.${UPLOAD_ERROR_KEY[upload.error ?? "failed"]}`, {
          size: Math.floor(CHAT_UPLOAD_MAX_BYTES / (1024 * 1024)),
        })}
      </Status>
    );
  }
  if (upload.status === "uploading") {
    return <span className="text-12 text-meta">{t("upload.uploading")}</span>;
  }
  return (
    <span className="text-12 text-meta tabular-nums">
      {fileSize(upload.sizeBytes)}
    </span>
  );
}

/** The files attached to the message being written. */
export function ComposerUploadList({
  uploads,
  onRemove,
}: {
  uploads: readonly ComposerUpload[];
  onRemove: (localId: string) => void;
}) {
  const t = useTranslations("workbench");
  if (uploads.length === 0) return null;
  return (
    <ul
      aria-label={t("upload.list")}
      className="m-0 flex list-none flex-wrap gap-6 p-0"
    >
      {uploads.map((upload) => (
        <li
          key={upload.localId}
          className="flex max-w-full items-center gap-8 rounded-menu border border-line bg-lit py-2 pr-2 pl-10"
        >
          <span
            title={upload.fileName}
            className="max-w-200 overflow-hidden text-13 text-ellipsis whitespace-nowrap text-ink"
          >
            {upload.fileName}
          </span>
          <UploadState upload={upload} />
          <IconButton
            icon="x"
            size={26}
            label={t("upload.remove", { name: upload.fileName })}
            onClick={() => onRemove(upload.localId)}
          />
        </li>
      ))}
    </ul>
  );
}

/** The files a sent user message carried (names and sizes, nothing else). */
export function SentUploads({
  uploads,
}: {
  uploads: readonly MessageUpload[];
}) {
  const t = useTranslations("workbench");
  const fileSize = useFileSize();
  if (uploads.length === 0) return null;
  return (
    <ul
      aria-label={t("upload.sent_list")}
      className="m-0 flex list-none flex-wrap justify-end gap-6 p-0"
    >
      {uploads.map((upload, index) => (
        <li
          key={`${upload.fileName}-${index}`}
          title={upload.fileName}
          className="flex max-w-full items-center gap-8 rounded-menu border border-line bg-surface px-10 py-4"
        >
          <span className="max-w-200 overflow-hidden text-13 text-ellipsis whitespace-nowrap text-ink">
            {upload.fileName}
          </span>
          <span className="text-12 text-meta tabular-nums">
            {fileSize(upload.sizeBytes)}
          </span>
        </li>
      ))}
    </ul>
  );
}
