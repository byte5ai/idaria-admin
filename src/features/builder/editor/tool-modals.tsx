"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import {
  Button,
  Code,
  Field,
  Hint,
  IconButton,
  Modal,
  Prose,
  Segmented,
  Stack,
  Status,
  TextArea,
  TextInput,
} from "@/components/ui";
import type { JsonPatch, ToolSpec } from "@/lib/core/builder-types";
import {
  type ImportResult,
  mapJsonSchemaArray,
  mapOpenAPI,
} from "@/lib/core/openapi-to-tools";
import {
  deletePersonalTemplate,
  listCuratedTemplates,
  listPersonalTemplates,
  savePersonalTemplate,
} from "@/lib/core/tool-templates";

import { errorText, snakeKey } from "./shared";

/** Same id rule as the catalog: `_2`, `_3` … on a collision. */
function withFreeId(tool: ToolSpec, taken: readonly string[]): ToolSpec {
  if (!taken.includes(tool.id)) return tool;
  let n = 2;
  while (taken.includes(`${tool.id}_${n}`)) n += 1;
  return { ...tool, id: `${tool.id}_${n}` };
}

export function ToolTemplateModal({
  takenIds,
  onClose,
  onInsert,
}: {
  takenIds: readonly string[];
  onClose: () => void;
  onInsert: (tool: ToolSpec) => void;
}) {
  const t = useTranslations("builder.editor");
  const [personal, setPersonal] = useState(listPersonalTemplates);
  const curated = listCuratedTemplates();
  const all = [...personal, ...curated];

  return (
    <Modal open onClose={onClose} width={640} title={t("template.title")}>
      <ul className="m-0 flex list-none flex-col gap-8 p-0">
        {all.map((template) => (
          <li
            key={template.id}
            className="flex min-w-0 items-start gap-8 rounded-control border border-line bg-surface p-12"
          >
            <button
              type="button"
              className="flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-4 border-0 bg-transparent p-0 text-left hover:opacity-80"
              onClick={() => {
                onInsert(withFreeId(template.tool, takenIds));
                onClose();
              }}
            >
              <span className="text-14 font-medium text-ink">
                {template.label}
              </span>
              <span className="text-13 leading-[1.45] text-text">
                {template.blurb}
              </span>
              <Code size={12} color="meta">
                {template.tool.id}
              </Code>
            </button>
            {template.source === "personal" ? (
              <IconButton
                icon="x"
                size={26}
                label={t("template.delete", { name: template.label })}
                onClick={() => {
                  deletePersonalTemplate(template.id);
                  setPersonal(listPersonalTemplates());
                }}
              />
            ) : null}
          </li>
        ))}
      </ul>
    </Modal>
  );
}

export function SaveTemplateModal({
  tool,
  onClose,
}: {
  tool: ToolSpec;
  onClose: () => void;
}) {
  const t = useTranslations("builder.editor");
  const [name, setName] = useState(tool.id);
  const label = name.trim();
  const submit = () => {
    if (!label) return;
    savePersonalTemplate({ label, tool });
    onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      width={420}
      title={t("template.save_title")}
      description={t("template.save_description")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("button.cancel")}
          </Button>
          <Button variant="primary" disabled={!label} onClick={submit}>
            {t("template.save_confirm")}
          </Button>
        </>
      }
    >
      <Field label={t("template.save_name")}>
        <TextInput
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") submit();
          }}
        />
      </Field>
    </Modal>
  );
}

type ImportFormat = "openapi" | "jsonschema";

function useImportPreview(format: ImportFormat, text: string) {
  const t = useTranslations("builder.editor.import");
  return useMemo<ImportResult | null>(() => {
    if (!text.trim()) return null;
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return {
        tools: [],
        errors: [{ path: "<root>", reason: t("invalid_json") }],
      };
    }
    const translate = (key: string) => t(`validation.${snakeKey(key)}`);
    return format === "openapi"
      ? mapOpenAPI(parsed, translate)
      : mapJsonSchemaArray(parsed, translate);
  }, [format, text, t]);
}

export function ToolImportModal({
  takenIds,
  onClose,
  onImport,
}: {
  takenIds: readonly string[];
  onClose: () => void;
  onImport: (patches: JsonPatch[]) => Promise<boolean>;
}) {
  const t = useTranslations("builder.editor");
  const [format, setFormat] = useState<ImportFormat>("openapi");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const result = useImportPreview(format, text);
  const fresh = (result?.tools ?? []).filter(
    (tool) => !takenIds.includes(tool.id),
  );
  const collisions = (result?.tools.length ?? 0) - fresh.length;

  const confirm = async () => {
    setBusy(true);
    setError(null);
    const done = await onImport(
      fresh.map((tool) => ({ op: "add", path: "/tools/-", value: tool })),
    ).catch((err: unknown) => {
      setError(errorText(err));
      return false;
    });
    setBusy(false);
    if (done) onClose();
  };

  return (
    <Modal
      open
      onClose={busy ? undefined : onClose}
      width={640}
      title={t("import.title")}
      description={t("import.description")}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {t("button.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={fresh.length === 0}
            onClick={() => void confirm()}
          >
            {t("import.confirm", { count: fresh.length })}
          </Button>
        </>
      }
    >
      <Stack>
        <Segmented<ImportFormat>
          aria-label={t("import.format")}
          value={format}
          onChange={setFormat}
          options={[
            { value: "openapi", label: t("import.openapi") },
            { value: "jsonschema", label: t("import.jsonschema") },
          ]}
        />
        <TextArea
          mono
          rows={9}
          value={text}
          aria-label={t("import.input")}
          placeholder={
            format === "openapi"
              ? '{ "openapi": "3.0.3", "paths": { … } }'
              : '[{ "id": "…", "description": "…", "input": { … } }]'
          }
          onChange={(event) => setText(event.target.value)}
        />
        {result ? (
          <Stack gap={8}>
            <Hint>
              {t("import.summary", {
                tools: result.tools.length,
                collisions,
                errors: result.errors.length,
              })}
            </Hint>
            {result.tools.length > 0 && (
              <ul className="m-0 flex max-h-200 list-none flex-col gap-6 overflow-y-auto p-0">
                {result.tools.map((tool) => (
                  <li key={tool.id} className="flex min-w-0 flex-col gap-2">
                    <span className="flex items-center justify-between gap-8">
                      <Code>{tool.id}</Code>
                      {takenIds.includes(tool.id) && (
                        <Status tone="warn" size={12}>
                          {t("import.collision")}
                        </Status>
                      )}
                    </span>
                    <Hint>{tool.description}</Hint>
                  </li>
                ))}
              </ul>
            )}
            {result.errors.map((entry) => (
              <span
                key={`${entry.path}-${entry.reason}`}
                className="text-13 wrap-anywhere text-status-danger"
              >
                <Code size={12} color="text">
                  {entry.path}
                </Code>{" "}
                {entry.reason}
              </span>
            ))}
          </Stack>
        ) : (
          <Prose>{t("import.empty")}</Prose>
        )}
        {error && (
          <span role="alert" className="text-13 text-status-danger">
            {error}
          </span>
        )}
      </Stack>
    </Modal>
  );
}
