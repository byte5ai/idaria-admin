"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  Button,
  ErrorBlock,
  Field,
  Hint,
  Pane,
  Row,
  SecretInput,
  Segmented,
  Select,
  Skeleton,
  Stack,
  Status,
  TextArea,
  TextInput,
  TextLink,
} from "@/components/ui";
import { McpServerSelect } from "@/features/mcp/catalog/mcp-server-select";
import { isMcpServerField } from "@/features/mcp/catalog/plugin-setting";
import {
  ApiError,
  listInstalledSecretKeys,
  patchInstalledSecrets,
} from "@/lib/core/api";
import { enumOptionLabel, pickLocalized } from "@/lib/core/localized";
import {
  resolveSetupFieldHint,
  violatesSetupPattern,
} from "@/lib/core/setup-field-pattern";
import type { PluginSetupField } from "@/lib/core/store-types";

import {
  type FeatureActivationResult,
  parseFeatureActivation,
} from "./activation-codes";
import { OptionsField } from "./options-field";
import { ActivationNotice } from "./plugin-text";
import { oauthStartUrl, parseErrorBody, stringParams } from "./plugins-api";
import { fieldErrorText } from "./setup-form";

type FieldState = { draft: string; dirty: boolean; pendingDelete: boolean };

const CLEAN: FieldState = { draft: "", dirty: false, pendingDelete: false };

function readBoolean(raw: unknown): boolean | undefined {
  if (raw === true || raw === "true") return true;
  if (raw === false || raw === "false") return false;
  return undefined;
}

function isSecretField(field: PluginSetupField): boolean {
  return field.type === "secret" || field.type === "oauth";
}

function isOptionsField(field: PluginSetupField): boolean {
  return Boolean(field.options_provider && field.multi);
}

/** Editing what an installed plugin has stored. A save restarts the plugin. */
export function SetupFieldsPane({
  pluginId,
  fields,
  onChanged,
}: {
  pluginId: string;
  fields: readonly PluginSetupField[];
  onChanged: () => void;
}) {
  const t = useTranslations("plugins");
  const locale = useLocale();
  const tError = useTranslations("plugins.setup_error");
  const visible = useMemo(
    () => fields.filter((field) => field.type !== "json_file"),
    [fields],
  );
  const [stored, setStored] = useState<Set<string> | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [states, setStates] = useState<Record<string, FieldState>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<unknown>(undefined);
  const [fieldError, setFieldError] = useState<{
    key: string;
    text: string;
  } | null>(null);
  const [activation, setActivation] = useState<FeatureActivationResult | null>(
    null,
  );

  const load = useCallback(async () => {
    await listInstalledSecretKeys(pluginId)
      .then((state) => {
        setStored(new Set([...state.keys, ...state.config_keys]));
        setValues(state.config_values ?? {});
        return state;
      })
      .catch((cause: unknown) => {
        const empty =
          cause instanceof ApiError &&
          (cause.status === 503 || cause.status === 404);
        if (!empty) setError(cause);
        setStored(new Set());
        setValues({});
      });
  }, [pluginId]);

  useEffect(() => {
    void load();
  }, [load]);

  const stateOf = (key: string) => states[key] ?? CLEAN;
  const setState = (key: string, next: FieldState) => {
    setSaved(false);
    if (fieldError?.key === key) setFieldError(null);
    setStates((current) => ({ ...current, [key]: next }));
  };

  const isDelete = (field: PluginSetupField, state: FieldState): boolean =>
    state.pendingDelete ||
    (state.dirty &&
      state.draft === "" &&
      !isSecretField(field) &&
      (stored?.has(field.key) ?? false));

  const changed = visible.filter((field) => {
    if (isOptionsField(field)) return false;
    const state = stateOf(field.key);
    return isDelete(field, state) || (state.dirty && state.draft.length > 0);
  });

  const invalid = new Set(
    visible
      .filter((field) => {
        if (isOptionsField(field)) return false;
        const state = stateOf(field.key);
        return (
          state.dirty &&
          !state.pendingDelete &&
          violatesSetupPattern(field, state.draft)
        );
      })
      .map((field) => field.key),
  );

  const save = async () => {
    setSaving(true);
    setSaved(false);
    setError(undefined);
    setFieldError(null);
    const set: Record<string, string> = {};
    const remove: string[] = [];
    for (const field of changed) {
      const state = stateOf(field.key);
      if (isDelete(field, state)) remove.push(field.key);
      else set[field.key] = state.draft;
    }
    await patchInstalledSecrets(pluginId, {
      ...(Object.keys(set).length > 0 ? { set } : {}),
      ...(remove.length > 0 ? { delete: remove } : {}),
    })
      .then((state) => {
        setStored(new Set([...state.keys, ...state.config_keys]));
        setValues(state.config_values ?? {});
        setStates({});
        setSaved(true);
        setActivation(parseFeatureActivation(state.activation));
        onChanged();
        return state;
      })
      .catch((cause: unknown) => {
        const body = parseErrorBody(cause);
        const field = visible.find((item) => item.key === body?.field);
        if (
          body?.code !== "runtime.setup_field_invalid" ||
          !field ||
          isOptionsField(field) ||
          field.type === "oauth"
        ) {
          setError(cause);
          return;
        }
        const hint = resolveSetupFieldHint(
          fields,
          field.key,
          body.hint,
          locale,
        );
        setFieldError({
          key: field.key,
          text: fieldErrorText(
            {
              code: body.reason,
              params: stringParams(body.params),
              message: hint ?? t("setup.pattern_mismatch"),
            },
            field,
            pickLocalized(field.label, locale) ?? field.key,
            hint,
            tError,
          ),
        });
      });
    setSaving(false);
  };

  const onOptionsSaved = (raw: unknown) => {
    setActivation(parseFeatureActivation(raw));
    onChanged();
  };

  const renderField = (field: PluginSetupField) => {
    const state = stateOf(field.key);
    const label = pickLocalized(field.label, locale) ?? field.key;
    const help = pickLocalized(field.help, locale);
    const hint =
      field.type === "oauth"
        ? undefined
        : pickLocalized(field.pattern_hint, locale);
    const secret = isSecretField(field);
    const isStored = stored?.has(field.key) ?? false;
    const storedValue = secret ? undefined : values[field.key];

    if (isOptionsField(field)) {
      return (
        <OptionsField
          key={field.key}
          pluginId={pluginId}
          fieldKey={field.key}
          label={label}
          storedValue={values[field.key]}
          onSaved={onOptionsSaved}
        />
      );
    }

    if (field.type === "oauth") {
      const connected = stored?.has(`oauth.${field.key}`) ?? false;
      return (
        <Field
          key={field.key}
          label={label}
          qualifier={t("setup.qualifier_secret")}
          hint={help}
        >
          <Row gap={12} justify="between">
            <Status tone={connected ? "ok" : "neutral"}>
              {t(connected ? "setup.connected" : "setup.not_connected")}
            </Status>
            <Button
              size={32}
              icon="plug"
              onClick={() => {
                window.location.assign(oauthStartUrl(pluginId, field.key));
              }}
            >
              {t(connected ? "setup.reconnect" : "setup.connect")}
            </Button>
          </Row>
        </Field>
      );
    }

    const aside = (
      <Row gap={10}>
        <span className="text-12 text-meta">
          {secret ? null : t("setup.storage_config")}
        </span>
        {isStored && (
          <TextLink
            onClick={() =>
              setState(field.key, {
                ...CLEAN,
                pendingDelete: !state.pendingDelete,
              })
            }
          >
            {t(state.pendingDelete ? "setup.undo_delete" : "setup.delete")}
          </TextLink>
        )}
      </Row>
    );

    const lines = [
      state.pendingDelete ? t("setup.pending_delete") : null,
      field.type === "secret" ? t("setup.no_password") : null,
      invalid.has(field.key) ? null : hint,
      help,
    ].filter(Boolean);
    const defaultOption = field.enum?.find(
      (option) => option.value === field.default,
    );
    const status =
      field.type === "enum" && !state.pendingDelete
        ? isStored
          ? t("setup.stored")
          : field.default
            ? t("setup.not_set_default", {
                default: defaultOption
                  ? enumOptionLabel(defaultOption, locale)
                  : String(field.default),
              })
            : t("setup.not_set")
        : !secret &&
            field.type !== "boolean" &&
            isStored &&
            !state.pendingDelete
          ? t("setup.clear_to_delete")
          : null;
    const hintNode =
      status || lines.length > 0 || field.pattern_unavailable ? (
        <Stack gap={4}>
          {status && <span>{status}</span>}
          {lines.map((line) => (
            <span key={line}>{line}</span>
          ))}
          {field.pattern_unavailable && (
            <span className="text-status-warning">
              {t("setup.pattern_unavailable")}
            </span>
          )}
        </Stack>
      ) : undefined;
    const errorText = invalid.has(field.key)
      ? (hint ?? t("setup.pattern_mismatch"))
      : fieldError?.key === field.key
        ? fieldError.text
        : undefined;

    const update = (draft: string) =>
      setState(field.key, { draft, dirty: true, pendingDelete: false });

    if (field.type === "boolean") {
      const explicit = readBoolean(
        state.pendingDelete
          ? undefined
          : state.dirty
            ? state.draft
            : storedValue,
      );
      const fallback = readBoolean(field.default);
      const effective = explicit ?? fallback;
      return (
        <Field
          key={field.key}
          label={label}
          aside={aside}
          error={errorText}
          hint={
            explicit === undefined && fallback !== undefined
              ? t("setup.default_not_saved")
              : hintNode
          }
        >
          <Segmented
            aria-label={label}
            value={effective === undefined ? "" : String(effective)}
            options={[
              { value: "true", label: t("setup.yes") },
              { value: "false", label: t("setup.no") },
            ]}
            onChange={(next) =>
              setState(field.key, {
                draft: next,
                dirty: next !== storedValue,
                pendingDelete: false,
              })
            }
          />
        </Field>
      );
    }

    if (isMcpServerField(field)) {
      return (
        <Field
          key={field.key}
          label={label}
          aside={aside}
          hint={hintNode}
          error={errorText}
        >
          <McpServerSelect
            field={field}
            label={label}
            value={state.dirty ? state.draft : (storedValue ?? "")}
            disabled={state.pendingDelete || saving}
            onChange={update}
          />
        </Field>
      );
    }

    if (field.type === "enum" && field.enum && field.enum.length > 0) {
      return (
        <Field
          key={field.key}
          label={label}
          aside={aside}
          hint={hintNode}
          error={errorText}
        >
          <Select
            value={state.dirty ? state.draft : (storedValue ?? "")}
            disabled={state.pendingDelete || saving}
            placeholder={t("setup.not_set")}
            options={field.enum.map((option) => ({
              value: option.value,
              label: enumOptionLabel(option, locale),
            }))}
            onChange={update}
          />
        </Field>
      );
    }

    const value = state.dirty ? state.draft : (storedValue ?? "");
    return (
      <Field
        key={field.key}
        label={label}
        qualifier={secret ? t("setup.qualifier_secret") : undefined}
        aside={aside}
        hint={hintNode}
        error={errorText}
      >
        {secret ? (
          <SecretInput
            stored={isStored && !state.pendingDelete}
            value={value}
            disabled={state.pendingDelete || saving}
            invalid={Boolean(errorText)}
            placeholder={
              state.pendingDelete
                ? undefined
                : isStored
                  ? undefined
                  : field.placeholder
            }
            onChange={(event) => update(event.target.value)}
          />
        ) : field.multiline ? (
          <TextArea
            mono
            rows={4}
            value={value}
            disabled={state.pendingDelete || saving}
            onChange={(event) => update(event.target.value)}
          />
        ) : (
          <TextInput
            mono
            value={value}
            disabled={state.pendingDelete || saving}
            invalid={Boolean(errorText)}
            placeholder={field.placeholder}
            onChange={(event) => update(event.target.value)}
          />
        )}
      </Field>
    );
  };

  return (
    <div id="setup-fields" className="scroll-mt-24">
      <Pane
        title={t("setup.title")}
        description={t("setup.description")}
        pad={20}
        gap={16}
      >
        {stored === null ? (
          <Stack>
            <Skeleton height={42} />
            <Skeleton height={42} />
          </Stack>
        ) : (
          <Stack>
            {visible.map(renderField)}
            <Row gap={12}>
              <Button
                variant="primary"
                loading={saving}
                disabled={changed.length === 0 || invalid.size > 0}
                onClick={() => void save()}
              >
                {changed.length > 0
                  ? t("setup.save_count", { count: changed.length })
                  : t("setup.save")}
              </Button>
              <Hint>
                {saved && activation?.state !== "errored"
                  ? t("setup.saved")
                  : t("setup.restart_note")}
              </Hint>
            </Row>
            {activation?.state === "errored" && (
              <ActivationNotice
                lead={t("setup.saved_not_started")}
                code={activation.error_code}
                detail={activation.error}
              />
            )}
            {error !== undefined && (
              <ErrorBlock error={error} onRetry={undefined} />
            )}
          </Stack>
        )}
      </Pane>
    </div>
  );
}
