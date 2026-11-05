"use client";

import type { Monaco, OnMount } from "@monaco-editor/react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";

import { Skeleton } from "@/components/ui";

const MonacoEditor = dynamic(
  () => import("@monaco-editor/react").then((module) => module.default),
  {
    ssr: false,
    loading: () => <Skeleton height={240} className="rounded-editor" />,
  },
);

const THEME = "omadia-editor";

function token(name: string): string | undefined {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return value.startsWith("#") ? value : undefined;
}

function themeColors(): Record<string, string> {
  const colors: Record<string, string | undefined> = {
    "editor.background": token("--web-card"),
    "editorGutter.background": token("--web-card"),
    "editor.foreground": token("--light-neutral"),
    "editor.lineHighlightBackground": token("--web-card-line"),
    "editorLineNumber.foreground": token("--dim"),
  };
  return Object.fromEntries(
    Object.entries(colors).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  );
}

function prepare(monaco: Monaco) {
  // Editor surfaces are hard and dark in both themes, like `Pre`.
  monaco.editor.defineTheme(THEME, {
    base: "vs-dark",
    inherit: true,
    rules: [],
    colors: themeColors(),
  });
  const ts = monaco.languages.typescript;
  ts.typescriptDefaults.setCompilerOptions({
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.NodeJs,
    jsx: ts.JsxEmit.Preserve,
    strict: false,
    noImplicitAny: false,
    esModuleInterop: true,
    allowJs: true,
    skipLibCheck: true,
  });
}

export function MonacoSurface({
  value,
  onChange,
  language,
  height,
  path,
  readOnly,
  onMount,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  language: "typescript" | "json" | "html";
  height: number;
  path?: string;
  readOnly?: boolean;
  onMount?: OnMount;
  label: string;
}) {
  const t = useTranslations("builder.editor");
  return (
    <div
      aria-label={label}
      role="group"
      className="overflow-hidden rounded-editor border border-line bg-web-card"
    >
      <MonacoEditor
        height={height}
        language={language}
        path={path}
        theme={THEME}
        value={value}
        loading={t("editor.loading")}
        beforeMount={prepare}
        onMount={onMount}
        onChange={(next) => onChange(next ?? "")}
        options={{
          readOnly,
          minimap: { enabled: false },
          fontSize: 13,
          lineHeight: 20,
          scrollBeyondLastLine: false,
          wordWrap: "on",
          tabSize: 2,
          insertSpaces: true,
          renderLineHighlight: "gutter",
          automaticLayout: true,
          suggest: { showWords: false },
        }}
      />
    </div>
  );
}
