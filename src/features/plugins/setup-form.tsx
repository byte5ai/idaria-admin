"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";

import {
  DropZone,
  Field,
  Hint,
  SecretInput,
  Select,
  Stack,
  Switch,
  TextArea,
  TextInput,
} from "@/components/ui";
import { McpServerSelect } from "@/features/mcp/catalog/mcp-server-select";
import { isMcpServerField } from "@/features/mcp/catalog/plugin-setting";
import { enumOptionLabel, pickLocalized } from "@/lib/core/localized";
import {
  nativePatternAttribute,
  violatesSetupPattern,
} from "@/lib/core/setup-field-pattern";
import type { InstallSetupField } from "@/lib/core/store-types";

export type SetupFieldError = {
  code?: string;
  params?: Record<string, string>;
  message: string;
};

export type SetupErrors = Record<string, SetupFieldError>;
export type SetupDraft = Record<string, string | boolean>;
export type SetupFiles = Record<string, File>;

type Translate = (key: string, values?: Record<string, string>) => string;

const WRONG_TYPE: Readonly<Record<string, string>> = {
  string: "wrong_type_text",
  secret: "wrong_type_text",
  enum: "wrong_type_text",
  url: "wrong_type_url",
  boolean: "wrong_type_boolean",
  integer: "wrong_type_integer",
  host_list: "wrong_type_host_list",
};

const LABEL_ONLY: Readonly<Record<string, string>> = {
  required: "required",
  invalid_url: "invalid_url",
  not_submittable: "not_submittable",
};

const UPLOAD: Readonly<Record<string, string>> = {
  too_large: "upload_too_large",
  not_json: "upload_not_json",
  not_an_object: "upload_not_an_object",
};

const PARAM_KEYS: Readonly<
  Record<string, ReadonlyArray<readonly [string, readonly string[]]>>
> = {
  invalid_host: [["invalid_host", ["host"]]],
  unexpected_document: [
    ["upload_unexpected_value", ["key", "actual", "expected"]],
    ["upload_unexpected_missing", ["key", "expected"]],
  ],
  missing_value: [["upload_missing_value", ["path", "target"]]],
  bad_extract_path: [["upload_bad_extract_path", ["path", "target"]]],
};

function paramText(error: SetupFieldError, t: Translate): string | undefined {
  for (const [key, needed] of PARAM_KEYS[error.code ?? ""] ?? []) {
    if (needed.every((name) => typeof error.params?.[name] === "string")) {
      return t(key, error.params);
    }
  }
  return undefined;
}

function fieldErrorText(
  error: SetupFieldError,
  field: InstallSetupField,
  label: string,
  hint: string | undefined,
  t: Translate,
): string {
  const code = error.code;
  if (code === undefined) return error.message;
  if (code === "pattern_mismatch") {
    return hint ?? t("pattern_mismatch", { label });
  }
  const labelOnly = LABEL_ONLY[code];
  if (labelOnly) return t(labelOnly, { label });
  if (code === "wrong_type") {
    const key = WRONG_TYPE[field.type];
    return key ? t(key, { label }) : error.message;
  }
  if (code === "enum_mismatch") {
    const allowed = (field.enum ?? []).map((entry) => entry.value).join(", ");
    return allowed ? t("enum_mismatch", { label, allowed }) : error.message;
  }
  if (PARAM_KEYS[code]) return paramText(error, t) ?? error.message;
  const upload = UPLOAD[code];
  return upload ? t(upload) : error.message;
}

/**
 * The fields asked during the installation. The functions and the form below
 * take the whole schema and leave the hidden fields out themselves.
 */
export function installableFields(
  fields: readonly InstallSetupField[] | undefined,
): InstallSetupField[] {
  return (fields ?? []).filter((field) => !field.install_hidden);
}

/** Keys a `json_file` upload fills in, so they lose the client check. */
function uploadCovered(fields: readonly InstallSetupField[]): Set<string> {
  const covered = new Set<string>();
  for (const field of fields) {
    if (field.type !== "json_file" || !field.extracts) continue;
    for (const target of Object.keys(field.extracts)) covered.add(target);
  }
  return covered;
}

export function initialDraft(fields: readonly InstallSetupField[]): SetupDraft {
  const draft: SetupDraft = {};
  for (const field of installableFields(fields)) {
    if (field.type === "boolean") {
      draft[field.key] = field.default === true || field.default === "true";
    } else if (Array.isArray(field.default)) {
      draft[field.key] = field.default.join("\n");
    } else if (
      typeof field.default === "string" ||
      typeof field.default === "number"
    ) {
      draft[field.key] = String(field.default);
    } else {
      draft[field.key] = "";
    }
  }
  return draft;
}

function splitHosts(raw: string): string[] {
  return raw
    .split(/[\s,]+/)
    .map((host) => host.trim())
    .filter(Boolean);
}

/** Typed values for the install API. Mirrors the server's coercion. */
export function extractValues(
  fields: readonly InstallSetupField[],
  draft: SetupDraft,
): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const field of installableFields(fields)) {
    if (field.type === "json_file" || field.type === "oauth") continue;
    const raw = draft[field.key];
    if (field.type === "boolean") {
      values[field.key] = raw === true;
      continue;
    }
    if (typeof raw !== "string") continue;
    if (raw === "" && !field.required) continue;
    if (field.type === "integer") {
      const number = Number(raw);
      values[field.key] = Number.isFinite(number) ? number : raw;
    } else if (field.type === "host_list") {
      values[field.key] = splitHosts(raw);
    } else {
      values[field.key] = raw;
    }
  }
  return values;
}

export function fileDocuments(
  files: SetupFiles,
): Promise<Record<string, string>> {
  return Promise.all(
    Object.entries(files).map(
      async ([key, file]) => [key, await file.text()] as const,
    ),
  ).then((entries) => Object.fromEntries(entries));
}

/** Client checks. The server stays the authority. */
export function validateDraft(
  fields: readonly InstallSetupField[],
  draft: SetupDraft,
  files: SetupFiles,
): SetupErrors {
  const covered = uploadCovered(fields);
  const anyFile = Object.keys(files).length > 0;
  const errors: SetupErrors = {};
  for (const field of installableFields(fields)) {
    if (field.type === "oauth" || field.type === "boolean") continue;
    if (field.type === "json_file") {
      if (field.required && !files[field.key]) {
        errors[field.key] = { code: "required", message: field.key };
      }
      continue;
    }
    const raw = draft[field.key];
    const value = typeof raw === "string" ? raw : "";
    if (value === "") {
      if (field.required && !(covered.has(field.key) && anyFile)) {
        errors[field.key] = { code: "required", message: field.key };
      }
      continue;
    }
    if (
      nativePatternAttribute(field.pattern) !== undefined &&
      violatesSetupPattern(field, value)
    ) {
      errors[field.key] = { code: "pattern_mismatch", message: field.key };
    }
  }
  return errors;
}

function isShort(field: InstallSetupField | undefined): boolean {
  if (!field || field.multiline) return false;
  return (
    field.type === "string" ||
    field.type === "url" ||
    field.type === "integer" ||
    field.type === "enum"
  );
}

function SetupFieldInput({
  field,
  value,
  file,
  error,
  disabled,
  onChange,
  onFile,
}: {
  field: InstallSetupField;
  value: string | boolean | undefined;
  file: File | undefined;
  error: SetupFieldError | undefined;
  disabled: boolean;
  onChange: (next: string | boolean) => void;
  onFile: (next: File) => void;
}) {
  const t = useTranslations("plugins");
  const tError = useTranslations("plugins.setup_error");
  const locale = useLocale();
  const label = pickLocalized(field.label, locale) ?? field.key;
  const help = pickLocalized(field.help, locale);
  const patternHint = pickLocalized(field.pattern_hint, locale);
  const errorText = error
    ? fieldErrorText(error, field, label, patternHint, tError)
    : undefined;
  const text = typeof value === "string" ? value : "";
  const hints = (
    <Stack gap={4}>
      {field.type === "secret" && <span>{t("setup.no_password")}</span>}
      {patternHint && !errorText && <span>{patternHint}</span>}
      {field.pattern_unavailable && (
        <span className="text-status-warning">
          {t("setup.pattern_unavailable")}
        </span>
      )}
      {help && field.type !== "boolean" && <span>{help}</span>}
    </Stack>
  );
  const hasHint =
    field.type === "secret" ||
    Boolean(patternHint) ||
    Boolean(field.pattern_unavailable) ||
    (Boolean(help) && field.type !== "boolean");

  if (field.type === "boolean") {
    return (
      <Switch
        checked={value === true}
        onChange={onChange}
        label={label}
        disabled={disabled}
        description={
          help ??
          t(
            field.default === true || field.default === "true"
              ? "setup.default_on"
              : "setup.default_off",
          )
        }
      />
    );
  }

  if (isMcpServerField(field)) {
    return (
      <Field
        label={label}
        required={field.required}
        hint={help}
        error={errorText}
      >
        <McpServerSelect
          field={field}
          label={label}
          value={text}
          disabled={disabled}
          onChange={onChange}
        />
      </Field>
    );
  }

  return (
    <Field
      label={label}
      required={field.required}
      qualifier={
        field.type === "secret" ? t("setup.qualifier_secret") : undefined
      }
      hint={hasHint ? hints : undefined}
      error={errorText}
    >
      {field.type === "json_file" ? (
        <DropZone
          label={file ? file.name : t("setup.json_file_label", { label })}
          hint={
            field.extracts
              ? t("setup.json_file_hint", {
                  count: Object.keys(field.extracts).length,
                })
              : undefined
          }
          accept={field.accept ?? "application/json"}
          disabled={disabled}
          onFile={onFile}
        />
      ) : field.type === "enum" ? (
        <Select
          value={text}
          disabled={disabled}
          invalid={Boolean(errorText)}
          onChange={onChange}
          options={[
            ...(field.required
              ? []
              : [{ value: "", label: t("setup.do_not_set") }]),
            ...(field.enum ?? []).map((option) => ({
              value: option.value,
              label: enumOptionLabel(option, locale),
            })),
          ]}
        />
      ) : field.type === "secret" && !field.multiline ? (
        <SecretInput
          value={text}
          disabled={disabled}
          invalid={Boolean(errorText)}
          placeholder={field.placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : field.multiline || field.type === "host_list" ? (
        <TextArea
          mono
          rows={field.type === "host_list" ? 3 : 6}
          value={text}
          disabled={disabled}
          placeholder={field.placeholder}
          spellCheck={false}
          autoComplete="off"
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <TextInput
          mono
          type={field.type === "integer" ? "number" : "text"}
          step={field.type === "integer" ? 1 : undefined}
          value={text}
          disabled={disabled}
          invalid={Boolean(errorText)}
          placeholder={
            field.placeholder ??
            (field.type === "url" ? "https://…" : undefined)
          }
          spellCheck={false}
          autoComplete="off"
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </Field>
  );
}

/**
 * Says once that the plugin still has to be connected, also when the manifest
 * hides the OAuth field during the installation.
 */
function OAuthAfterInstall({
  fields,
}: {
  fields: readonly InstallSetupField[];
}) {
  const t = useTranslations("plugins");
  const locale = useLocale();
  const format = useFormatter();
  const hint = <Hint>{t("setup.oauth_after_install")}</Hint>;
  const labels = installableFields(fields).map(
    (field) => pickLocalized(field.label, locale) ?? field.key,
  );
  if (labels.length === 0) return hint;
  return (
    <Field label={format.list(labels)} qualifier={t("setup.qualifier_secret")}>
      {hint}
    </Field>
  );
}

/** Controlled setup fields of an install job, also used inside the chain. */
export function SetupForm({
  fields,
  draft,
  files,
  errors,
  disabled = false,
  onDraft,
  onFiles,
}: {
  fields: readonly InstallSetupField[];
  draft: SetupDraft;
  files: SetupFiles;
  errors: SetupErrors;
  disabled?: boolean;
  onDraft: (next: SetupDraft) => void;
  onFiles: (next: SetupFiles) => void;
}) {
  const oauthFields = fields.filter((field) => field.type === "oauth");
  const inputs = installableFields(fields).filter(
    (field) => field.type !== "oauth",
  );
  const rows: InstallSetupField[][] = [];
  for (let index = 0; index < inputs.length; index += 1) {
    const field = inputs[index] as InstallSetupField;
    const next = inputs[index + 1];
    if (isShort(field) && isShort(next)) {
      rows.push([field, next as InstallSetupField]);
      index += 1;
    } else {
      rows.push([field]);
    }
  }

  const input = (field: InstallSetupField) => (
    <SetupFieldInput
      key={field.key}
      field={field}
      value={draft[field.key]}
      file={files[field.key]}
      error={errors[field.key]}
      disabled={disabled}
      onChange={(next) => onDraft({ ...draft, [field.key]: next })}
      onFile={(next) => onFiles({ ...files, [field.key]: next })}
    />
  );

  if (rows.length === 0 && oauthFields.length === 0) return null;
  return (
    <Stack gap={16}>
      {rows.map((row) =>
        row.length === 2 ? (
          <div
            key={row[0]?.key}
            className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-12"
          >
            {row.map(input)}
          </div>
        ) : (
          input(row[0] as InstallSetupField)
        ),
      )}
      {oauthFields.length > 0 && <OAuthAfterInstall fields={oauthFields} />}
    </Stack>
  );
}
