"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import {
  Field,
  Hint,
  Pane,
  Row,
  Select,
  Stack,
  TextArea,
  TextInput,
} from "@/components/ui";
import { ApiError } from "@/lib/core/api";
import type { JsonPatch, SetupField } from "@/lib/core/builder-types";

import { useWorkspace } from "../workspace-context";
import { ManifestPreview } from "./manifest-preview";
import { SetupFieldsEditor } from "./setup-fields-editor";
import { ListField, SaveStatus, useSaveState } from "./shared";

const TEXT_AUTOSAVE_MS = 500;

const CATEGORIES = [
  "productivity",
  "crm",
  "documents",
  "communication",
  "analysis",
  "other",
];

/** Text bound to one spec path. Keeps typing local until it is committed. */
function useSpecText(
  path: string,
  server: string,
  send: (patches: JsonPatch[]) => void,
) {
  const [value, setValue] = useState(server);
  const committed = useRef(server);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (server === committed.current) return;
    committed.current = server;

    if (timer.current === null) setValue(server);
  }, [server]);

  const commit = (next: string) => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    if (next === committed.current) return;
    committed.current = next;
    send([{ op: "add", path, value: next }]);
  };

  const onDebouncedChange = (next: string) => {
    setValue(next);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => commit(next), TEXT_AUTOSAVE_MS);
  };

  return { value, setValue, commit, onDebouncedChange };
}

function BlurField({
  label,
  path,
  server,
  send,
  mono,
  placeholder,
  disabled,
}: {
  label: string;
  path: string;
  server: string;
  send: (patches: JsonPatch[]) => void;
  mono?: boolean;
  placeholder?: string;
  disabled: boolean;
}) {
  const text = useSpecText(path, server, send);
  return (
    <Field label={label}>
      <TextInput
        mono={mono}
        value={text.value}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => text.setValue(event.target.value)}
        onBlur={() => text.commit(text.value)}
      />
    </Field>
  );
}

function AutosaveField({
  label,
  path,
  server,
  send,
  rows,
  disabled,
}: {
  label: string;
  path: string;
  server: string;
  send: (patches: JsonPatch[]) => void;
  rows: number;
  disabled: boolean;
}) {
  const text = useSpecText(path, server, send);
  return (
    <Field label={label}>
      <TextArea
        rows={rows}
        value={text.value}
        disabled={disabled}
        onChange={(event) => text.onDebouncedChange(event.target.value)}
        onBlur={() => text.commit(text.value)}
      />
    </Field>
  );
}

export function SpecSection() {
  const t = useTranslations("builder.editor");
  const { draft, patchSpec, readOnly, reloadDraft } = useWorkspace();
  const { spec } = draft;
  const save = useSaveState();

  const send = (patches: JsonPatch[]) => {
    void save.track(() => patchSpec(patches));
  };
  const addTo = (path: string, items: readonly unknown[], value: string) =>
    send([{ op: "add", path, value: [...items, value] }]);
  const removeFrom = (path: string, items: readonly unknown[], index: number) =>
    send([
      { op: "add", path, value: items.filter((_, other) => other !== index) },
    ]);
  const setupSave = useSaveState();
  const [setupRevision, setSetupRevision] = useState(0);
  const replaceSetup = (next: SetupField[]) => {
    void setupSave.track(() =>
      patchSpec(
        [{ op: "add", path: "/setup_fields", value: next }],
        spec.setup_fields ?? [],
      ).catch(async (err: unknown) => {
        if (!(
          err instanceof ApiError &&
          err.status === 409 &&
          err.code === "builder.setup_fields_changed"
        ))
          throw err;
        await reloadDraft();
        // Discard the rejected input even when its own server value did not change.
        setSetupRevision((revision) => revision + 1);
        throw new Error(t("setup.conflict"));
      }),
    );
  };

  // The server only accepts these values; an unknown one stays visible.
  const categoryOptions = [
    ...CATEGORIES,
    ...(spec.category && !CATEGORIES.includes(spec.category)
      ? [spec.category]
      : []),
  ].map((value) => ({
    value,
    label: CATEGORIES.includes(value) ? t(`spec.category_${value}`) : value,
  }));

  const list = (
    label: string,
    path: string,
    items: readonly unknown[],
    placeholder: string,
    mono = false,
  ) => (
    <ListField
      label={label}
      items={items}
      placeholder={placeholder}
      mono={mono}
      disabled={readOnly}
      onAdd={(value) => addTo(path, items, value)}
      onRemove={(index) => removeFrom(path, items, index)}
    />
  );

  return (
    <Stack gap={16}>
      <Row justify="between">
        <Hint>{t("spec.rule")}</Hint>
        <SaveStatus state={save.state} />
      </Row>
      <Pane title={t("spec.title_identity")} pad={16}>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] items-start gap-12">
          <BlurField
            mono
            label={t("spec.id")}
            path="/id"
            server={spec.id ?? ""}
            placeholder="com.example.agent.demo"
            send={send}
            disabled={readOnly}
          />
          <BlurField
            label={t("spec.name")}
            path="/name"
            server={spec.name ?? ""}
            send={send}
            disabled={readOnly}
          />
          <BlurField
            mono
            label={t("spec.version")}
            path="/version"
            server={spec.version ?? ""}
            placeholder="0.1.0"
            send={send}
            disabled={readOnly}
          />
          <BlurField
            mono
            label={t("spec.domain")}
            path="/domain"
            server={spec.domain ?? ""}
            placeholder="odoo.hr"
            send={send}
            disabled={readOnly}
          />
          <BlurField
            label={t("spec.author")}
            path="/author"
            server={spec.author ?? ""}
            send={send}
            disabled={readOnly}
          />
          <Field label={t("spec.category")}>
            <Select
              value={spec.category}
              disabled={readOnly}
              options={categoryOptions}
              onChange={(value) =>
                send([{ op: "add", path: "/category", value }])
              }
            />
          </Field>
        </div>
      </Pane>
      <Pane title={t("spec.title_text")} pad={16}>
        <Stack>
          <AutosaveField
            label={t("spec.description")}
            path="/description"
            server={spec.description ?? ""}
            rows={3}
            send={send}
            disabled={readOnly}
          />
          <AutosaveField
            label={t("spec.when_to_use")}
            path="/playbook/when_to_use"
            server={spec.playbook?.when_to_use ?? ""}
            rows={3}
            send={send}
            disabled={readOnly}
          />
        </Stack>
      </Pane>
      <Pane title={t("spec.title_behavior")} pad={16}>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] items-start gap-16">
          {list(
            t("spec.not_for"),
            "/playbook/not_for",
            spec.playbook?.not_for ?? [],
            t("spec.not_for_placeholder"),
          )}
          {list(
            t("spec.example_prompts"),
            "/playbook/example_prompts",
            spec.playbook?.example_prompts ?? [],
            t("spec.example_prompts_placeholder"),
          )}
        </div>
      </Pane>
      <Pane title={t("spec.title_wiring")} pad={16}>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] items-start gap-16">
          {list(
            t("spec.depends_on"),
            "/depends_on",
            spec.depends_on ?? [],
            t("spec.depends_on_placeholder"),
            true,
          )}
          {list(
            t("spec.outbound"),
            "/network/outbound",
            spec.network?.outbound ?? [],
            t("spec.outbound_placeholder"),
            true,
          )}
        </div>
      </Pane>
      <Pane title={t("spec.title_setup")} pad={16}>
        <SaveStatus state={setupSave.state} />
        <SetupFieldsEditor
          key={setupRevision}
          fields={spec.setup_fields ?? []}
          providers={spec.oauth_providers ?? []}
          disabled={readOnly}
          onReplace={replaceSetup}
        />
      </Pane>
      <Pane pad={16}>
        <ManifestPreview />
      </Pane>
    </Stack>
  );
}
