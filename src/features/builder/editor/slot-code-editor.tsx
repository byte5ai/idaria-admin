"use client";

import type { Monaco, OnMount } from "@monaco-editor/react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button, Stack } from "@/components/ui";
import { getDraftLibs, patchBuilderSlot } from "@/lib/core/api";
import type { BuilderLib, BuildErrorRow } from "@/lib/core/builder-types";

import { useWorkspace } from "../workspace-context";
import { MonacoSurface } from "./monaco-surface";
import { errorText, type SaveState, SaveStatus } from "./shared";

const AUTOSAVE_MS = 800;
const MAX_LISTED_ERRORS = 8;

type Editor = Parameters<OnMount>[0];

/** Every editor of one draft shares the template's type definitions. */
const libsByDraft = new Map<string, Promise<readonly BuilderLib[]>>();

function loadLibs(draftId: string): Promise<readonly BuilderLib[]> {
  const known = libsByDraft.get(draftId);
  if (known) return known;
  const loading = getDraftLibs(draftId)
    .then((response) => response.libs)
    .catch(() => {
      // Imports stay unresolved in the editor, the build still reports them.
      libsByDraft.delete(draftId);
      return [] as readonly BuilderLib[];
    });
  libsByDraft.set(draftId, loading);
  return loading;
}

export function SlotCodeEditor({
  slotKey,
  fallback = "",
  language = "typescript",
  height = 320,
  label,
  hint,
  errors = [],
  saveButton,
}: {
  slotKey: string;
  /** Scaffold shown until the slot holds code. */
  fallback?: string;
  language?: "typescript" | "html";
  height?: number;
  label: ReactNode;
  hint?: ReactNode;
  /** Compiler errors of this slot's target file. */
  errors?: readonly BuildErrorRow[];
  saveButton?: boolean;
}) {
  const t = useTranslations("builder.editor");
  const { draft, applyDraft, readOnly } = useWorkspace();
  const server = draft.slots[slotKey];
  const [value, setValue] = useState(server ?? fallback);
  const [status, setStatus] = useState<SaveState>({ kind: "idle" });

  const valueRef = useRef(value);
  const savedRef = useRef(server ?? fallback);
  const timer = useRef<number | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const monacoRef = useRef<Monaco | null>(null);
  const draftId = draft.id;

  const save = useCallback(async () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    const source = valueRef.current;
    if (source === savedRef.current) return;
    setStatus({ kind: "saving" });
    await patchBuilderSlot(draftId, slotKey, source)
      .then((response) => {
        savedRef.current = source;
        applyDraft(response.draft);
        setStatus(
          valueRef.current === source ? { kind: "saved" } : { kind: "dirty" },
        );
        return response;
      })
      .catch((err: unknown) => {
        setStatus({ kind: "error", message: errorText(err) });
      });
  }, [applyDraft, draftId, slotKey]);

  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  // A slot switch unmounts the editor: pending text goes out first.
  useEffect(
    () => () => {
      if (valueRef.current !== savedRef.current) void saveRef.current();
    },
    [],
  );

  // The builder or another window changed the slot.
  useEffect(() => {
    if (server === undefined || server === savedRef.current) return;
    savedRef.current = server;
    if (timer.current === null) {
      valueRef.current = server;

      setValue(server);
    }
  }, [server]);

  const onChange = (next: string) => {
    if (next === valueRef.current) return;
    valueRef.current = next;
    setValue(next);
    setStatus({ kind: "dirty" });
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void save(), AUTOSAVE_MS);
  };

  const onMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      void saveRef.current();
    });
    if (language === "typescript") {
      void loadLibs(draftId).then((libs) => {
        for (const lib of libs) {
          monaco.languages.typescript.typescriptDefaults.addExtraLib(
            lib.content,
            lib.path,
          );
        }
        return libs;
      });
    }
    applyMarkers();
  };

  const applyMarkers = useCallback(() => {
    const model = editorRef.current?.getModel();
    const monaco = monacoRef.current;
    if (!model || !monaco) return;
    monaco.editor.setModelMarkers(
      model,
      "tsc",
      errors.map((row) => ({
        severity: monaco.MarkerSeverity.Error,
        startLineNumber: row.line,
        startColumn: row.column,
        endLineNumber: row.line,
        endColumn: row.column + 1,
        message: `${row.code}: ${row.message}`,
        source: "tsc",
      })),
    );
  }, [errors]);

  useEffect(applyMarkers, [applyMarkers]);

  return (
    <Stack gap={8}>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-12">
        <span className="min-w-0 text-13 font-medium text-meta">{label}</span>
        <div className="flex min-w-0 flex-wrap items-center gap-12">
          <SaveStatus
            state={status}
            idle={server !== undefined ? t("save.saved") : undefined}
          />
          {saveButton && (
            <Button
              size={32}
              disabled={readOnly || status.kind === "saving"}
              onClick={() => void save()}
            >
              {t("button.save")}
            </Button>
          )}
        </div>
      </div>
      <MonacoSurface
        value={value}
        language={language}
        height={height}
        path={`${slotKey}.${language === "html" ? "html" : "tsx"}`}
        readOnly={readOnly}
        label={slotKey}
        onChange={onChange}
        onMount={onMount}
      />
      {errors.slice(0, MAX_LISTED_ERRORS).map((row) => (
        <span
          key={`${row.file}:${row.line}:${row.column}:${row.code}`}
          className="text-13 wrap-anywhere text-status-danger"
        >
          {t("slot.error_line", { line: row.line, message: row.message })}
        </span>
      ))}
      {errors.length > MAX_LISTED_ERRORS && (
        <span className="text-13 text-status-danger">
          {t("slot.error_more", { count: errors.length - MAX_LISTED_ERRORS })}
        </span>
      )}
      {hint && <span className="text-13 leading-[1.45] text-meta">{hint}</span>}
    </Stack>
  );
}
