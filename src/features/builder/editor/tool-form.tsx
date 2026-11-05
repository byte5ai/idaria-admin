"use client";

import { useTranslations } from "next-intl";
import {
  type KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Code,
  Field,
  Hint,
  Menu,
  Pane,
  Row,
  Stack,
  TextInput,
  TextLink,
} from "@/components/ui";
import type { JsonPatch, ToolSpec } from "@/lib/core/builder-types";
import {
  ensureTopLevelObject,
  type JsonSchemaNode,
} from "@/lib/core/json-schema-shape";
import { TOOL_ID_PATTERN } from "@/lib/core/zod-schema-for-tool-spec";

import { useWorkspace } from "../workspace-context";
import { MonacoSurface } from "./monaco-surface";
import {
  isSaveShortcut,
  type SaveState,
  SaveStatus,
  useDebouncedCommit,
} from "./shared";
import { SlotCodeEditor } from "./slot-code-editor";
import { SaveTemplateModal } from "./tool-modals";
import { SchemaTable } from "./tool-schema";

const AUTOSAVE_MS = 500;

/** The slot that carries this tool's code, when the template has one per tool. */
function useToolSlot(toolId: string) {
  const { draft, templateSlots } = useWorkspace();
  const needle = toolId.toLowerCase();
  const key =
    Object.keys(draft.slots).find((slot) =>
      slot.toLowerCase().includes(needle),
    ) ??
    templateSlots.find((slot) => slot.key.toLowerCase().includes(needle))?.key;
  const targetFile = templateSlots.find(
    (slot) => slot.key === key,
  )?.target_file;
  return { key, targetFile };
}

function JsonSchemaEditor({
  value,
  readOnly,
  onChange,
}: {
  value: JsonSchemaNode;
  readOnly: boolean;
  onChange: (value: JsonSchemaNode) => void;
}) {
  const t = useTranslations("builder.editor");
  const [text, setText] = useState(() => JSON.stringify(value, null, 2));
  const [error, setError] = useState<string | null>(null);

  const change = (next: string) => {
    setText(next);
    let parsed: unknown;
    try {
      parsed = JSON.parse(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("schema.json_invalid"));
      return;
    }
    if (
      parsed === null ||
      typeof parsed !== "object" ||
      Array.isArray(parsed)
    ) {
      setError(t("schema.json_object"));
      return;
    }
    setError(null);
    onChange(parsed as JsonSchemaNode);
  };

  return (
    <Stack gap={8}>
      <MonacoSurface
        value={text}
        language="json"
        height={240}
        readOnly={readOnly}
        label={t("schema.title")}
        onChange={change}
      />
      {error && <span className="text-13 text-status-danger">{error}</span>}
    </Stack>
  );
}

export function ToolForm({
  tool,
  index,
  otherIds,
  status,
  onPatch,
  onRenamed,
  onRemove,
}: {
  tool: ToolSpec;
  index: number;
  otherIds: readonly string[];
  status: SaveState;
  onPatch: (patches: JsonPatch[]) => Promise<boolean>;
  onRenamed: (id: string) => void;
  onRemove: () => void;
}) {
  const t = useTranslations("builder.editor");
  const { build, readOnly } = useWorkspace();
  const [id, setId] = useState(tool.id);
  const [description, setDescription] = useState(tool.description ?? "");
  const [idError, setIdError] = useState<string>();
  const [descriptionError, setDescriptionError] = useState<string>();
  const [schema, setSchema] = useState(() => ensureTopLevelObject(tool.input));
  const [mode, setMode] = useState<"guided" | "json">("guided");
  const [saveTemplate, setSaveTemplate] = useState(false);
  const idSave = useDebouncedCommit(AUTOSAVE_MS);
  const descriptionSave = useDebouncedCommit(AUTOSAVE_MS);
  const schemaSave = useDebouncedCommit(AUTOSAVE_MS);
  const committedSchema = useRef(JSON.stringify(tool.input ?? null));

  // The builder or another window changed the tool while the form is open.
  const incoming = JSON.stringify(tool.input ?? null);
  useEffect(() => {
    if (incoming === committedSchema.current) return;
    committedSchema.current = incoming;

    setSchema(ensureTopLevelObject(tool.input));
  }, [incoming, tool.input]);

  const commitId = (next: string) => {
    if (next === tool.id) return;
    if (!next) return setIdError(t("tool.id_empty"));
    if (!TOOL_ID_PATTERN.test(next)) return setIdError(t("tool.id_format"));
    if (otherIds.includes(next)) return setIdError(t("tool.id_taken"));
    setIdError(undefined);
    void onPatch([
      { op: "remove", path: `/tools/${index}` },
      { op: "add", path: `/tools/${index}`, value: { ...tool, id: next } },
    ]).then((done) => {
      if (done) onRenamed(next);
      return done;
    });
  };

  const commitDescription = (next: string) => {
    if (next === (tool.description ?? "")) return;
    if (!next.trim()) return setDescriptionError(t("tool.description_empty"));
    setDescriptionError(undefined);
    void onPatch([
      { op: "add", path: `/tools/${index}/description`, value: next },
    ]);
  };

  const changeSchema = (next: JsonSchemaNode) => {
    setSchema(next);
    schemaSave.schedule(() => {
      committedSchema.current = JSON.stringify(next);
      void onPatch([{ op: "add", path: `/tools/${index}/input`, value: next }]);
    });
  };

  const flushAll = () => {
    idSave.flush();
    descriptionSave.flush();
    schemaSave.flush();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!isSaveShortcut(event)) return;
    event.preventDefault();
    flushAll();
  };

  const slot = useToolSlot(tool.id);
  const errors = useMemo(
    () =>
      build.phase === "failed" && slot.targetFile
        ? build.errors.filter((row) => row.file === slot.targetFile)
        : [],
    [build, slot.targetFile],
  );

  return (
    <div onKeyDown={onKeyDown} className="min-w-0">
      <Pane
        pad={16}
        title={<span className="font-mono">{tool.id}</span>}
        description={t("tool.autosave")}
        actions={
          <>
            <SaveStatus state={status} />
            <Menu
              label={t("tool.actions")}
              items={[
                {
                  label: t("tool.save_template"),
                  onSelect: () => setSaveTemplate(true),
                },
                {
                  label: t("tool.remove"),
                  danger: true,
                  disabled: readOnly,
                  onSelect: onRemove,
                },
              ]}
            />
          </>
        }
      >
        <Stack>
          <div className="grid grid-cols-[minmax(0,.7fr)_minmax(0,1.3fr)] items-start gap-12">
            <Field label={t("tool.id")} error={idError}>
              <TextInput
                mono
                value={id}
                disabled={readOnly}
                spellCheck={false}
                onChange={(event) => {
                  const next = event.target.value;
                  setId(next);
                  idSave.schedule(() => commitId(next));
                }}
                onBlur={idSave.flush}
              />
            </Field>
            <Field
              required
              label={t("tool.description")}
              error={descriptionError}
            >
              <TextInput
                value={description}
                disabled={readOnly}
                onChange={(event) => {
                  const next = event.target.value;
                  setDescription(next);
                  descriptionSave.schedule(() => commitDescription(next));
                }}
                onBlur={descriptionSave.flush}
              />
            </Field>
          </div>
          <Stack gap={8}>
            <Row justify="between" gap={12}>
              <span className="text-13 font-medium text-meta">
                {t("schema.title")}
              </span>
              <TextLink
                onClick={() => {
                  schemaSave.flush();
                  setMode(mode === "guided" ? "json" : "guided");
                }}
              >
                {mode === "guided"
                  ? t("schema.as_json")
                  : t("schema.as_guided")}
              </TextLink>
            </Row>
            {mode === "guided" ? (
              <SchemaTable
                node={schema}
                disabled={readOnly}
                onChange={changeSchema}
              />
            ) : (
              <JsonSchemaEditor
                value={schema}
                readOnly={readOnly}
                onChange={changeSchema}
              />
            )}
          </Stack>
          {slot.key ? (
            <SlotCodeEditor
              key={slot.key}
              slotKey={slot.key}
              height={240}
              errors={errors}
              label={
                <>
                  {t("tool.code")}
                  {slot.targetFile && (
                    <>
                      {" · "}
                      <Code size={12} color="meta">
                        {slot.targetFile}
                      </Code>
                    </>
                  )}
                </>
              }
            />
          ) : (
            <Hint>{t("tool.no_slot")}</Hint>
          )}
        </Stack>
      </Pane>
      {saveTemplate && (
        <SaveTemplateModal tool={tool} onClose={() => setSaveTemplate(false)} />
      )}
    </div>
  );
}
