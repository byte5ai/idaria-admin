"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import {
  Button,
  Field,
  Hint,
  InheritedValue,
  InlineNotice,
  Modal,
  Mono,
  SearchInput,
  Select,
  Stack,
  Switch,
  TextArea,
  TextInput,
  TextLink,
} from "@/components/ui";
import type {
  PluginCatalogEntryDto,
  PluginSetupFieldDto,
} from "@/lib/core/agents";
import { enumOptionLabel, pickLocalized } from "@/lib/core/localized";

type ConfigValue = string | boolean | number | string[];
const FILTER_FROM = 8;
const UNSET = "__unset";

export function isOverridden(values: Record<string, unknown>, key: string) {
  return Object.hasOwn(values, key) && values[key] !== undefined;
}

export function countOverrides(
  fields: readonly PluginSetupFieldDto[],
  values: Record<string, unknown>,
) {
  return fields.filter((field) => isOverridden(values, field.key)).length;
}

function defaultText(field: PluginSetupFieldDto): string | undefined {
  if (field.default === undefined) return undefined;
  return Array.isArray(field.default)
    ? field.default.join(", ")
    : String(field.default);
}

function Control({
  field,
  value,
  disabled,
  onChange,
}: {
  field: PluginSetupFieldDto;
  value: unknown;
  disabled: boolean;
  onChange: (next: ConfigValue) => void;
}) {
  const t = useTranslations("orchestrators");
  const locale = useLocale();
  const placeholder = defaultText(field) ?? t("plugin_config.not_set");

  switch (field.type) {
    case "enum":
      return (
        <Select
          value={typeof value === "string" ? value : UNSET}
          disabled={disabled}
          options={[
            { value: UNSET, label: t("plugin_config.not_set") },
            ...(field.enum ?? []).map((option) => ({
              value: option.value,
              label: enumOptionLabel(option, locale),
            })),
          ]}
          onChange={(next) => {
            if (next !== UNSET) onChange(next);
          }}
        />
      );
    case "boolean":
      return (
        <Switch
          checked={
            value === true || (value === undefined && field.default === true)
          }
          disabled={disabled}
          label={pickLocalized(field.label, locale) ?? field.key}
          onChange={(next) => onChange(next)}
        />
      );
    case "number":
      return (
        <TextInput
          mono
          type="number"
          disabled={disabled}
          placeholder={placeholder}
          value={typeof value === "number" ? String(value) : ""}
          onChange={(event) => {
            const parsed = Number(event.target.value);
            if (event.target.value !== "" && Number.isFinite(parsed)) {
              onChange(parsed);
            }
          }}
        />
      );
    case "host_list":
      return (
        <TextArea
          mono
          rows={3}
          disabled={disabled}
          placeholder={placeholder}
          value={Array.isArray(value) ? value.join("\n") : ""}
          onChange={(event) =>
            onChange(
              event.target.value
                .split("\n")
                .map((line) => line.trim())
                .filter(Boolean),
            )
          }
        />
      );
    default:
      return (
        <TextInput
          mono={field.type === "url"}
          type={
            field.type === "secret" || field.type === "password"
              ? "password"
              : field.type === "url"
                ? "url"
                : "text"
          }
          autoComplete="off"
          disabled={disabled}
          placeholder={placeholder}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
        />
      );
  }
}

/** Overrides of one plugin for one orchestrator. Saved with the assignment. */
export function PluginConfigModal({
  entry,
  values,
  disabled,
  onChange,
  onReset,
  onResetAll,
  onClose,
}: {
  entry: PluginCatalogEntryDto;
  values: Record<string, unknown>;
  disabled: boolean;
  onChange: (key: string, value: ConfigValue) => void;
  onReset: (key: string) => void;
  onResetAll: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("orchestrators");
  const locale = useLocale();
  const [filter, setFilter] = useState("");
  const fields = entry.setup_fields;
  const overrides = countOverrides(fields, values);

  const visible = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    if (!needle) return fields;
    return fields.filter((field) => {
      const label = pickLocalized(field.label, locale) ?? "";
      const help = pickLocalized(field.help, locale) ?? "";
      return `${field.key} ${label} ${help}`.toLowerCase().includes(needle);
    });
  }, [fields, filter, locale]);

  return (
    <Modal
      open
      onClose={onClose}
      width={640}
      title={t("plugin_config.title", { plugin: entry.name })}
      description={
        <span className="inline-flex flex-wrap items-center gap-8">
          <Mono size={12} color="meta">
            {entry.id}
          </Mono>
          <Mono size={12} color="meta">
            {entry.version}
          </Mono>
        </span>
      }
      footer={
        <>
          <Hint>{t("plugin_config.unsaved_hint")}</Hint>
          <Button variant="primary" onClick={onClose}>
            {t("plugin_config.done")}
          </Button>
        </>
      }
    >
      <Stack gap={16}>
        <Stack gap={8}>
          <Hint>
            {overrides > 0
              ? `${t("plugin_config.override_summary", {
                  set: overrides,
                  total: fields.length,
                })} · ${t("plugin_config.intro_mixed")}`
              : t("plugin_config.intro_all_from_store")}
          </Hint>
          {overrides > 0 && (
            <div>
              <TextLink onClick={onResetAll} disabled={disabled}>
                {t("plugin_config.reset_all")}
              </TextLink>
            </div>
          )}
        </Stack>
        {fields.length > FILTER_FROM && (
          <SearchInput
            label={t("plugin_config.filter_placeholder")}
            placeholder={t("plugin_config.filter_placeholder")}
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          />
        )}
        {visible.length === 0 && <Hint>{t("plugin_config.filter_empty")}</Hint>}
        {visible.map((field) => {
          const overridden = isOverridden(values, field.key);
          const secret = field.type === "secret" || field.type === "password";
          const fallback = defaultText(field);
          return (
            <Stack key={field.key} gap={8}>
              <Field
                label={pickLocalized(field.label, locale) ?? field.key}
                hint={pickLocalized(field.help, locale)}
                aside={
                  <InheritedValue
                    source={overridden ? "override" : "store"}
                    label={
                      overridden
                        ? t("plugin_config.status_overridden")
                        : fallback
                          ? t("plugin_config.status_from_store_with_default", {
                              default: fallback,
                            })
                          : t("plugin_config.status_from_store")
                    }
                    resetLabel={t("plugin_config.reset")}
                    onReset={() => onReset(field.key)}
                  />
                }
              >
                <Control
                  field={field}
                  value={values[field.key]}
                  disabled={disabled}
                  onChange={(next) => onChange(field.key, next)}
                />
              </Field>
              <span className="inline-flex flex-wrap items-center gap-8 text-12 text-meta">
                <Mono size={12} color="meta">
                  {field.key}
                </Mono>
                <span>{field.type}</span>
                <span
                  title={t(
                    secret
                      ? "plugin_config.badge_secret_title"
                      : "plugin_config.badge_config_title",
                  )}
                >
                  {t(
                    secret
                      ? "plugin_config.badge_secret"
                      : "plugin_config.badge_config",
                  )}
                </span>
              </span>
              {secret && (
                <InlineNotice
                  tone="warn"
                  title={t("plugin_config.no_password_warning")}
                />
              )}
            </Stack>
          );
        })}
      </Stack>
    </Modal>
  );
}
