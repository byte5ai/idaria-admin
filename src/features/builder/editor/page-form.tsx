"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Field,
  Hint,
  Radio,
  RadioGroup,
  Select,
  Stack,
  Switch,
  TextInput,
} from "@/components/ui";
import type {
  JsonPatch,
  ToolSpec,
  UiRoute,
  UiRouteRenderMode,
  UiRouteUiTemplate,
} from "@/lib/core/builder-types";

import { useWorkspace } from "../workspace-context";
import { PagePreview } from "./page-preview";
import { snakeKey } from "./shared";
import { SlotCodeEditor } from "./slot-code-editor";

const ROUTE_ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
const MAX_REFRESH_SECONDS = 3600;
const NO_TOOL = "__none";
const DEFAULT_ITEM_TITLE = "${item.title}";

const RENDER_MODES: readonly UiRouteRenderMode[] = [
  "library",
  "react-ssr",
  "free-form-html",
];

function pascalize(id: string): string {
  return id
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

function reactScaffold(routeId: string, fetchError: string, noData: string) {
  const name = pascalize(routeId);
  return `interface PageProps {
  data: unknown;
  fetchError: string | null;
}

// Keep data-idaria-page="${routeId}" on the root element.
// The hydration script uses this attribute to find the mount.
export default function ${name}Page({ data, fetchError }: PageProps) {
  if (fetchError) {
    return (
      <main data-idaria-page="${routeId}" className="max-w-3xl mx-auto p-6">
        <p>${fetchError} {fetchError}</p>
      </main>
    );
  }
  const items = Array.isArray(data) ? data : [];
  if (items.length === 0) {
    return (
      <main data-idaria-page="${routeId}" className="max-w-3xl mx-auto p-6 text-center">
        ${noData}
      </main>
    );
  }
  return (
    <main data-idaria-page="${routeId}" className="max-w-3xl mx-auto p-6 space-y-2">
      <h1 className="text-2xl font-semibold mb-3">${name}</h1>
      <pre>{JSON.stringify(items, null, 2)}</pre>
    </main>
  );
}
`;
}

function freeFormScaffold(title: string, hint: string) {
  return `return htmlDoc({
  title: ${JSON.stringify(title)},
  refreshSeconds: 60,
  body: html\`
    <main class="max-w-3xl mx-auto p-6">
      <h1 class="text-2xl font-semibold mb-4">${title}</h1>
      <p class="text-sm">${hint}</p>
    </main>
  \`,
});
`;
}

/** A text value that is written when the field is left. */
function CommitInput({
  label,
  hint,
  server,
  mono,
  type = "text",
  maxLength,
  validate,
  disabled,
  onCommit,
}: {
  label: string;
  hint?: string;
  server: string;
  mono?: boolean;
  type?: "text" | "number";
  maxLength?: number;
  validate?: (value: string) => string | undefined;
  disabled: boolean;
  onCommit: (value: string) => void;
}) {
  const [value, setValue] = useState(server);
  const [seen, setSeen] = useState(server);
  if (seen !== server) {
    setSeen(server);
    setValue(server);
  }
  const error = validate?.(value);
  return (
    <Field label={label} hint={hint} error={error}>
      <TextInput
        mono={mono}
        type={type}
        value={value}
        maxLength={maxLength}
        disabled={disabled}
        onChange={(event) => setValue(event.target.value)}
        onBlur={() => {
          if (value !== server && !error) onCommit(value);
        }}
      />
    </Field>
  );
}

const FIELD_GRID =
  "grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] items-start gap-12";

function ItemTemplate({
  route,
  disabled,
  onPatch,
}: {
  route: UiRoute;
  disabled: boolean;
  onPatch: (patches: JsonPatch[]) => void;
}) {
  const t = useTranslations("builder.editor");
  const template = route.item_template;
  const update =
    (field: "title" | "subtitle" | "meta" | "url") => (value: string) => {
      const base = template ?? { title: DEFAULT_ITEM_TITLE };
      const next = { ...base };
      if (value) next[field] = value;
      else if (field !== "title") delete next[field];
      onPatch([{ op: "add", path: "/item_template", value: next }]);
    };
  return (
    <Stack gap={8}>
      <span className="text-13 font-medium text-meta">
        {t("page.item_title")}
      </span>
      <div className={FIELD_GRID}>
        <CommitInput
          mono
          label={t("page.item_field_title")}
          server={template?.title ?? DEFAULT_ITEM_TITLE}
          disabled={disabled}
          onCommit={update("title")}
        />
        <CommitInput
          mono
          label={t("page.item_field_subtitle")}
          server={template?.subtitle ?? ""}
          disabled={disabled}
          onCommit={update("subtitle")}
        />
        <CommitInput
          mono
          label={t("page.item_field_meta")}
          server={template?.meta ?? ""}
          disabled={disabled}
          onCommit={update("meta")}
        />
        <CommitInput
          mono
          label={t("page.item_field_url")}
          server={template?.url ?? ""}
          disabled={disabled}
          onCommit={update("url")}
        />
      </div>
      <Hint>{t("page.item_hint")}</Hint>
    </Stack>
  );
}

export function PageForm({
  route,
  tools,
  takenIds,
  onPatch,
  onRenamed,
}: {
  route: UiRoute;
  tools: readonly ToolSpec[];
  takenIds: readonly string[];
  /** Paths are relative to this route. */
  onPatch: (patches: JsonPatch[]) => void;
  onRenamed: (id: string) => void;
}) {
  const t = useTranslations("builder.editor");
  const { readOnly } = useWorkspace();
  const set = (path: string, value: unknown) =>
    onPatch([{ op: "add", path, value }]);

  const changeMode = (next: UiRouteRenderMode) => {
    const patches: JsonPatch[] = [
      { op: "add", path: "/render_mode", value: next },
    ];
    if (next === "library") {
      if (!route.ui_template) {
        patches.push({ op: "add", path: "/ui_template", value: "list-card" });
      }
      if (
        (route.ui_template ?? "list-card") === "list-card" &&
        !route.item_template
      ) {
        patches.push({
          op: "add",
          path: "/item_template",
          value: { title: DEFAULT_ITEM_TITLE },
        });
      }
    }
    onPatch(patches);
  };

  const changeTool = (id: string) => {
    if (id === NO_TOOL) {
      if (route.data_binding) {
        onPatch([{ op: "remove", path: "/data_binding" }]);
      }
      return;
    }
    set("/data_binding", {
      ...route.data_binding,
      source: "tool",
      tool_id: id,
    });
  };

  const validateId = (value: string) => {
    if (!ROUTE_ID_PATTERN.test(value)) return t("page.id_format");
    if (value !== route.id && takenIds.includes(value)) {
      return t("page.id_taken");
    }
    return undefined;
  };

  const validateRefresh = (value: string) => {
    const seconds = Number(value);
    return Number.isInteger(seconds) &&
      seconds >= 0 &&
      seconds <= MAX_REFRESH_SECONDS
      ? undefined
      : t("page.refresh_range", { max: MAX_REFRESH_SECONDS });
  };

  return (
    <Stack gap={16}>
      <div className={FIELD_GRID}>
        <CommitInput
          mono
          label={t("page.id")}
          hint={t("page.id_hint")}
          server={route.id}
          validate={validateId}
          disabled={readOnly}
          onCommit={(value) => {
            set("/id", value);
            onRenamed(value);
          }}
        />
        <CommitInput
          mono
          label={t("page.path")}
          hint={t("page.path_hint")}
          server={route.path}
          disabled={readOnly}
          onCommit={(value) => set("/path", value)}
        />
        <CommitInput
          label={t("page.tab_label")}
          hint={t("page.tab_label_hint")}
          maxLength={24}
          server={route.tab_label}
          disabled={readOnly}
          onCommit={(value) => set("/tab_label", value)}
        />
        <CommitInput
          label={t("page.page_title")}
          hint={t("page.page_title_hint")}
          maxLength={80}
          server={route.page_title}
          disabled={readOnly}
          onCommit={(value) => set("/page_title", value)}
        />
        <CommitInput
          mono
          type="number"
          label={t("page.refresh")}
          hint={t("page.refresh_hint")}
          server={String(route.refresh_seconds)}
          validate={validateRefresh}
          disabled={readOnly}
          onCommit={(value) => set("/refresh_seconds", Number(value))}
        />
      </div>
      <RadioGroup
        label={t("page.render_mode")}
        value={route.render_mode}
        disabled={readOnly}
        onChange={(value) => changeMode(value as UiRouteRenderMode)}
      >
        {RENDER_MODES.map((mode) => (
          <Radio
            key={mode}
            value={mode}
            label={t(`page.mode_${snakeKey(mode)}`)}
            description={t(`page.mode_${snakeKey(mode)}_hint`)}
          />
        ))}
      </RadioGroup>
      {route.render_mode === "library" && (
        <>
          <RadioGroup
            label={t("page.template")}
            value={route.ui_template ?? ""}
            disabled={readOnly}
            onChange={(value) =>
              set("/ui_template", value as UiRouteUiTemplate)
            }
          >
            <Radio
              value="list-card"
              label={t("page.template_list_card")}
              description={t("page.template_list_card_hint")}
            />
            <Radio
              value="kpi-tiles"
              label={t("page.template_kpi_tiles")}
              description={t("page.template_kpi_tiles_hint")}
            />
          </RadioGroup>
          {route.ui_template === "list-card" && (
            <ItemTemplate route={route} disabled={readOnly} onPatch={onPatch} />
          )}
        </>
      )}
      <Field label={t("page.data_source")} hint={t("page.data_source_hint")}>
        <Select
          value={route.data_binding?.tool_id ?? NO_TOOL}
          disabled={readOnly}
          options={[
            { value: NO_TOOL, label: t("page.no_tool") },
            ...tools.map((tool) => ({
              value: tool.id,
              label: tool.id,
              mono: true,
            })),
          ]}
          onChange={changeTool}
        />
      </Field>
      {route.render_mode === "react-ssr" && (
        <>
          <Switch
            label={t("page.interactive")}
            description={t("page.interactive_hint", { id: route.id })}
            checked={route.interactive === true}
            disabled={readOnly}
            onChange={(checked) => set("/interactive", checked)}
          />
          <SlotCodeEditor
            key={`ui-${route.id}-component`}
            slotKey={`ui-${route.id}-component`}
            fallback={reactScaffold(
              route.id,
              t("page.scaffold_fetch_error"),
              t("page.scaffold_no_data"),
            )}
            label={t("page.component")}
            hint={t("page.component_hint")}
          />
        </>
      )}
      {route.render_mode === "free-form-html" && (
        <SlotCodeEditor
          key={`ui-${route.id}-render`}
          slotKey={`ui-${route.id}-render`}
          fallback={freeFormScaffold(
            route.page_title,
            t("page.scaffold_replace"),
          )}
          label={t("page.render")}
          hint={t("page.render_hint")}
        />
      )}
      <PagePreview routeId={route.id} label={route.tab_label || route.id} />
    </Stack>
  );
}
