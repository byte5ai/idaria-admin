"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  DropZone,
  ErrorBlock,
  Fact,
  FactGrid,
  Field,
  Hint,
  InlineNotice,
  Pane,
  ProgressBeam,
  ResultReceipt,
  Row,
  Stack,
  Table,
  TableScroll,
  Td,
  TextInput,
  Th,
} from "@/components/ui";
import { ApiError, uploadDataset } from "@/lib/core/api";

import { useKnowledgeFormat } from "../shared/use-knowledge-format";
import {
  ACCEPT_ATTRIBUTE,
  fileProblem,
  type LocalPreview,
  MAX_MB,
  MAX_ROWS,
  readLocalPreview,
  type SheetReceipt,
  sheetsOf,
} from "./dataset-helpers";

export type DatasetImportProps = {
  onImported: (datasetId: string) => void;
};

/** Pick, look at the file, import, read the receipt. */
export function DatasetImport({ onImported }: DatasetImportProps) {
  const t = useTranslations("datasets");
  const format = useKnowledgeFormat();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<LocalPreview | null>(null);
  const [name, setName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [receipts, setReceipts] = useState<SheetReceipt[] | null>(null);
  const [problem, setProblem] = useState<"type" | "size" | null>(null);
  const [error, setError] = useState<unknown>(undefined);

  const pick = async (next: File) => {
    setReceipts(null);
    setError(undefined);
    const issue = fileProblem(next);
    setProblem(issue);
    setFile(issue ? null : next);
    setPreview(null);
    if (issue) return;
    await readLocalPreview(next)
      .then((result) => {
        setPreview(result);
        return result;
      })
      .catch(() => setPreview(null));
  };

  const reset = () => {
    setFile(null);
    setPreview(null);
    setName("");
    setProblem(null);
  };

  const upload = async () => {
    if (!file) return;
    setUploading(true);
    setError(undefined);
    setReceipts(null);
    await uploadDataset(file, name)
      .then((response) => {
        const sheets = sheetsOf(response);
        setReceipts(sheets);
        reset();
        onImported(sheets[0].dataset.datasetId);
        return response;
      })
      .catch((cause: unknown) => setError(cause));
    setUploading(false);
  };

  return (
    <>
      <Pane
        title={t("title.import")}
        description={t("import.limits", {
          rows: format.count(MAX_ROWS),
          size: format.count(MAX_MB),
        })}
      >
        <Stack>
          {file ? (
            <FilePreview file={file} preview={preview} />
          ) : (
            <DropZone
              label={t("import.drop")}
              hint={t("import.drop_hint")}
              accept={ACCEPT_ATTRIBUTE}
              disabled={uploading}
              onFile={(next) => void pick(next)}
            />
          )}
          {problem && (
            <InlineNotice
              tone="warn"
              title={t(`error.file_${problem}`, { size: MAX_MB })}
            >
              {t("import.pick_other")}
            </InlineNotice>
          )}
          {file && (
            <>
              <Field label={t("import.name")} hint={t("import.name_hint")}>
                <TextInput
                  value={name}
                  placeholder={file.name}
                  disabled={uploading}
                  onChange={(event) => setName(event.target.value)}
                />
              </Field>
              <Row>
                <Button
                  variant="primary"
                  icon="upload"
                  loading={uploading}
                  onClick={() => void upload()}
                >
                  {t("import.start")}
                </Button>
                <Button variant="ghost" disabled={uploading} onClick={reset}>
                  {t("import.other_file")}
                </Button>
                <Hint>{t("import.scan_hint")}</Hint>
              </Row>
            </>
          )}
          {uploading && <ProgressBeam label={t("import.running")} />}
          {error !== undefined && <ImportFailure error={error} />}
        </Stack>
      </Pane>
      {receipts && <ImportReceipts receipts={receipts} />}
    </>
  );
}

function FilePreview({
  file,
  preview,
}: {
  file: File;
  preview: LocalPreview | null;
}) {
  const t = useTranslations("datasets");
  const format = useKnowledgeFormat();
  const kb = Math.max(1, Math.round(file.size / 1024));
  return (
    <Stack>
      <FactGrid columns={3}>
        <Fact label={t("import.file")}>
          <Code>{file.name}</Code>
        </Fact>
        <Fact label={t("import.size")}>
          {t("import.size_value", { size: format.count(kb) })}
        </Fact>
        <Fact label={t("import.columns")}>
          {preview
            ? format.count(preview.columns.length)
            : t("import.columns_unknown")}
        </Fact>
      </FactGrid>
      {preview && preview.columns.length > 0 ? (
        <>
          <div className="overflow-hidden rounded-control border border-line">
            <TableScroll>
              <Table>
                <thead>
                  <tr>
                    {preview.columns.map((column, index) => (
                      <Th key={`${column}-${index}`}>{column}</Th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((row, rowIndex) => (
                    <tr key={rowIndex}>
                      {preview.columns.map((_, cellIndex) => (
                        <Td key={cellIndex}>{row[cellIndex] || "—"}</Td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </Table>
            </TableScroll>
          </div>
          <Hint>
            {t(preview.partial ? "import.preview_partial" : "import.preview")}
          </Hint>
        </>
      ) : (
        <Hint>
          {preview ? t("import.preview_empty") : t("import.preview_excel")}
        </Hint>
      )}
    </Stack>
  );
}

function ImportFailure({ error }: { error: unknown }) {
  const t = useTranslations("datasets");
  if (!(error instanceof ApiError)) return <ErrorBlock error={error} />;
  const known: Record<string, { what: string; todo: string }> = {
    "dataset.limit_file_size": {
      what: t("error.file_size", { size: MAX_MB }),
      todo: t("import.pick_other"),
    },
    "dataset.unsupported_type": {
      what: t("error.file_type"),
      todo: t("import.pick_other"),
    },
    "dataset.no_file": {
      what: t("error.no_file"),
      todo: t("import.pick_other"),
    },
    "dataset.import_failed": {
      what: t("error.import_failed"),
      todo: error.serverMessage ?? t("error.import_failed_todo"),
    },
  };
  const entry =
    known[error.code ?? ""] ??
    (error.status === 413 ? known["dataset.limit_file_size"] : undefined);
  return <ErrorBlock error={error} what={entry?.what} todo={entry?.todo} />;
}

function ImportReceipts({ receipts }: { receipts: SheetReceipt[] }) {
  const t = useTranslations("datasets");
  const format = useKnowledgeFormat();
  return (
    <Pane
      tone="ok"
      pad={16}
      gap={16}
      title={t("receipt.title", { count: receipts.length })}
    >
      {receipts.map((sheet) => (
        <ResultReceipt
          key={sheet.dataset.datasetId}
          label={
            sheet.sheetName
              ? t("receipt.sheet", { name: sheet.sheetName })
              : undefined
          }
          applied={t("receipt.rows", { count: sheet.dataset.rowCount })}
          skipped={t("receipt.scan", {
            scanned: format.count(sheet.privacyScan.scannedCells),
            masked: format.count(sheet.privacyScan.maskedCells),
          })}
          note={
            sheet.truncation.truncatedCellCount > 0
              ? t("receipt.truncated", {
                  count: sheet.truncation.truncatedCellCount,
                  columns: sheet.truncation.truncatedColumns.join(", "),
                })
              : undefined
          }
        />
      ))}
    </Pane>
  );
}
