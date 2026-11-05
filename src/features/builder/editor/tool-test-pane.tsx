"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import {
  Button,
  Divider,
  Field,
  Hint,
  Pane,
  Pre,
  Select,
  Stack,
  Status,
  Switch,
  TextArea,
  TextInput,
  TextLink,
} from "@/components/ui";
import { runBuilderPreviewToolCall } from "@/lib/core/api";
import type { ToolSpec } from "@/lib/core/builder-types";
import { composeFixPrompt } from "@/lib/core/compose-fix-prompt";
import {
  detectType,
  ensureTopLevelObject,
  type JsonSchemaNode,
} from "@/lib/core/json-schema-shape";

import { useWorkspace } from "../workspace-context";
import { errorText, SaveStatus, useSaveState } from "./shared";

const LOG_LINES = 30;

type Outcome = {
  result: unknown;
  isError: boolean;
  durationMs: number;
  input: Record<string, unknown>;
};

function stringify(value: unknown): string {
  if (typeof value === "string") return value;
  return JSON.stringify(value, null, 2) ?? String(value);
}

function lastLines(text: string): string {
  return text.split("\n").slice(-LOG_LINES).join("\n");
}

/** Turns the raw field values into the tool input, or names a broken field. */
function buildInput(
  properties: Record<string, JsonSchemaNode>,
  values: Record<string, string | boolean>,
): { input: Record<string, unknown>; invalid: string | null } {
  const input: Record<string, unknown> = {};
  for (const [key, node] of Object.entries(properties)) {
    const raw = values[key];
    if (raw === undefined || raw === "") continue;
    const type = detectType(node);
    if (type === "array" || type === "object") {
      try {
        input[key] = JSON.parse(String(raw));
      } catch {
        return { input, invalid: key };
      }
    } else if (type === "number" || type === "integer") {
      input[key] = Number(raw);
    } else {
      input[key] = raw;
    }
  }
  return { input, invalid: null };
}

function InputField({
  fieldKey,
  node,
  required,
  value,
  error,
  onChange,
}: {
  fieldKey: string;
  node: JsonSchemaNode;
  required: boolean;
  value: string | boolean | undefined;
  error?: string;
  onChange: (value: string | boolean) => void;
}) {
  const t = useTranslations("builder.editor");
  const type = detectType(node);
  if (type === "boolean") {
    return (
      <Switch
        label={fieldKey}
        checked={value === true}
        onChange={(checked) => onChange(checked)}
      />
    );
  }
  const label = fieldKey;
  if (type === "enum") {
    return (
      <Field label={label} required={required}>
        <Select
          value={typeof value === "string" ? value : ""}
          placeholder={t("test.pick")}
          options={(node.enum ?? []).map((entry) => ({
            value: String(entry),
            label: String(entry),
            mono: true,
          }))}
          onChange={onChange}
        />
      </Field>
    );
  }
  if (type === "array" || type === "object") {
    return (
      <Field
        label={label}
        required={required}
        error={error}
        hint={type === "array" ? t("test.array_hint") : t("test.object_hint")}
      >
        <TextArea
          mono
          rows={2}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
        />
      </Field>
    );
  }
  return (
    <Field label={label} required={required}>
      <TextInput
        mono
        type={type === "string" ? "text" : "number"}
        value={typeof value === "string" ? value : ""}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

export function ToolTestPane({ tool }: { tool: ToolSpec }) {
  const t = useTranslations("builder.editor");
  const { draft, build, smoke, patchSpec, sendToBuilder, readOnly } =
    useWorkspace();
  const schema = useMemo(() => ensureTopLevelObject(tool.input), [tool.input]);
  const properties = schema.properties ?? {};
  const required = schema.required ?? [];
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<string | null>(null);
  const save = useSaveState();

  const built = build.phase === "ok";
  const smokeResult = smoke?.results?.find((row) => row.toolId === tool.id);

  const run = async () => {
    const { input, invalid: broken } = buildInput(properties, values);
    setInvalid(broken);
    if (broken) return;
    setBusy(true);
    setRunError(null);
    setOutcome(null);
    await runBuilderPreviewToolCall(draft.id, tool.id, input)
      .then((response) => {
        setOutcome({ ...response, input });
        return response;
      })
      .catch((err: unknown) => setRunError(errorText(err)));
    setBusy(false);
  };

  const fix = (status: "threw" | "timeout" | "validation_failed", text = "") =>
    sendToBuilder(
      composeFixPrompt({
        kind: "smoke_failed",
        buildN: "buildN" in build ? build.buildN : undefined,
        smokeResults: [
          {
            toolId: tool.id,
            status,
            durationMs: outcome?.durationMs ?? smokeResult?.durationMs ?? 0,
            errorMessage: text,
          },
        ],
      }),
      "send",
    );

  const saveTestCase = () => {
    if (!outcome) return;
    const entry = {
      toolId: tool.id,
      input: outcome.input,
      expected: outcome.result,
    };
    void save.track(() =>
      patchSpec(
        Array.isArray(draft.spec.test_cases)
          ? [{ op: "add", path: "/test_cases/-", value: entry }]
          : [{ op: "add", path: "/test_cases", value: [entry] }],
      ),
    );
  };

  const smokeFailed = smokeResult && smokeResult.status !== "ok";

  return (
    <Pane title={t("test.title")} pad={16} gap={12}>
      <Stack>
        {Object.entries(properties).map(([key, node]) => (
          <InputField
            key={key}
            fieldKey={key}
            node={node}
            required={required.includes(key)}
            value={values[key]}
            error={invalid === key ? t("test.invalid_json") : undefined}
            onChange={(value) =>
              setValues((current) => ({ ...current, [key]: value }))
            }
          />
        ))}
        {Object.keys(properties).length === 0 && (
          <Hint>{t("test.no_input")}</Hint>
        )}
        <Button
          size={32}
          icon="play"
          loading={busy}
          disabled={!built}
          onClick={() => void run()}
        >
          {t("test.run")}
        </Button>
        {!built && <Hint>{t("test.needs_build")}</Hint>}
        {runError && (
          <>
            <Divider />
            <span
              role="alert"
              className="text-13 wrap-anywhere text-status-danger"
            >
              {runError}
            </span>
          </>
        )}
        {outcome && (
          <>
            <Divider />
            <Status tone={outcome.isError ? "down" : "ok"}>
              {t("test.result", {
                status: outcome.isError ? t("test.failed") : t("test.ok"),
                ms: Math.round(outcome.durationMs),
              })}
            </Status>
            {outcome.isError && typeof outcome.result === "string" && (
              <Hint>{t("test.log_tail", { lines: LOG_LINES })}</Hint>
            )}
            <Pre className="max-h-240 overflow-y-auto">
              {outcome.isError
                ? lastLines(stringify(outcome.result))
                : stringify(outcome.result)}
            </Pre>
            <div className="flex min-w-0 flex-wrap items-center justify-start gap-12">
              {outcome.isError ? (
                <Button
                  size={32}
                  variant="primary"
                  disabled={readOnly}
                  onClick={() => fix("threw", stringify(outcome.result))}
                >
                  {t("test.fix")}
                </Button>
              ) : (
                <TextLink
                  disabled={readOnly || save.state.kind === "saving"}
                  onClick={saveTestCase}
                >
                  {t("test.save_case")}
                </TextLink>
              )}
              <SaveStatus state={save.state} />
            </div>
          </>
        )}
        {!outcome && smokeFailed && (
          <>
            <Divider />
            <Status tone="down">
              {t("test.smoke_result", {
                status: smokeResult.status,
                ms: smokeResult.durationMs,
              })}
            </Status>
            {smokeResult.errorMessage && (
              <Pre className="max-h-240 overflow-y-auto">
                {lastLines(smokeResult.errorMessage)}
              </Pre>
            )}
            <Button
              size={32}
              variant="primary"
              disabled={readOnly}
              onClick={() =>
                fix(
                  smokeResult.status === "ok" ? "threw" : smokeResult.status,
                  smokeResult.errorMessage,
                )
              }
            >
              {t("test.fix")}
            </Button>
          </>
        )}
      </Stack>
    </Pane>
  );
}
