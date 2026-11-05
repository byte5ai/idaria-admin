"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Hint,
  ListRow,
  Modal,
  Stack,
  TextLink,
  useNow,
} from "@/components/ui";
import type {
  DiagramAttachment,
  OutgoingFileAttachment,
} from "@/lib/core/chat-sessions";

import { fileExtension, SIGNED_LINK_TTL_MS } from "./chat-model";

function Diagram({ attachment }: { attachment: DiagramAttachment }) {
  const t = useTranslations("workbench");
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  if (broken) return <Hint>{t("attachment.expired")}</Hint>;
  return (
    <>
      <button
        type="button"
        aria-label={t("attachment.enlarge", { name: attachment.altText })}
        onClick={() => setOpen(true)}
        className="flex max-w-full cursor-pointer flex-col gap-6 self-start rounded-12 border border-line bg-lit p-8 text-left hover:border-line-strong"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- signed middleware URL */}
        <img
          src={attachment.url}
          alt={attachment.altText}
          onError={() => setBroken(true)}
          className="max-h-500 w-auto max-w-full"
        />
        <span className="text-12 text-meta">
          {attachment.diagramKind}
          {attachment.cacheHit && ` · ${t("attachment.cached")}`}
        </span>
      </button>
      {open && (
        <Modal
          open
          width={640}
          onClose={() => setOpen(false)}
          title={attachment.altText}
          footer={
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t("button.close")}
            </Button>
          }
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- signed middleware URL */}
          <img
            src={attachment.url}
            alt={attachment.altText}
            className="w-full"
          />
        </Modal>
      )}
    </>
  );
}

/** Size in the largest unit that keeps it readable. */
function useFileSize() {
  const format = useFormatter();
  return (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    const value = bytes / 1024;
    if (value < 1024) {
      return `${format.number(value, { maximumFractionDigits: 1 })} KB`;
    }
    return `${format.number(value / 1024, { maximumFractionDigits: 1 })} MB`;
  };
}

/**
 * Signed links lapse after about 15 minutes and cannot be renewed here, so an
 * older turn says that instead of offering a dead link as if it worked.
 */
export function Attachments({
  images,
  files,
  finishedAt,
}: {
  images?: readonly DiagramAttachment[];
  files?: readonly OutgoingFileAttachment[];
  finishedAt?: number;
}) {
  const t = useTranslations("workbench");
  const now = useNow(60_000);
  const fileSize = useFileSize();
  const stale =
    finishedAt !== undefined &&
    now !== null &&
    now - finishedAt > SIGNED_LINK_TTL_MS;
  return (
    <Stack gap={8}>
      {images?.map((image, index) => (
        <Diagram key={`${image.url}-${index}`} attachment={image} />
      ))}
      {files?.map((file, index) => (
        <ListRow
          key={`${file.url}-${index}`}
          title={file.altText}
          subtitle={[
            fileExtension(file.altText) || file.mediaType,
            file.sizeBytes ? fileSize(file.sizeBytes) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          trailing={
            <TextLink href={file.url} external icon="download">
              {t("attachment.download")}
            </TextLink>
          }
        />
      ))}
      {stale && <Hint>{t("attachment.expired")}</Hint>}
    </Stack>
  );
}
