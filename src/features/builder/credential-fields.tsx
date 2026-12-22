"use client";

import { useLocale, useTranslations } from "next-intl";

import {
  Field,
  SecretInput,
  Stack,
  Status,
  Switch,
  TextInput,
} from "@/components/ui";
import type { SetupField } from "@/lib/core/builder-types";

import { credentialName } from "./use-preview-secrets";

/** One input per declared setup field. Stored values never come back. */
export function CredentialFields({
  fields,
  buffered,
  values,
  onChange,
  disabled,
}: {
  fields: readonly SetupField[];
  buffered: readonly string[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("builder");
  const locale = useLocale();
  return (
    <Stack>
      {fields.map((field) => {
        const stored = buffered.includes(field.key);
        const value = values[field.key] ?? "";
        const label = credentialName(field, locale);
        if (field.type === "boolean") {
          return (
            <Switch
              key={field.key}
              label={label}
              description={stored ? t("credential.stored") : field.description}
              checked={value === "true"}
              disabled={disabled}
              onChange={(checked) =>
                onChange(field.key, checked ? "true" : "false")
              }
            />
          );
        }
        return (
          <Field
            key={field.key}
            label={label}
            required={field.required}
            qualifier={
              field.type === "secret" ? t("credential.secret") : undefined
            }
            aside={
              stored ? (
                <Status tone="ok" size={12}>
                  {t("credential.stored")}
                </Status>
              ) : undefined
            }
            hint={field.description}
          >
            {field.type === "secret" ? (
              <SecretInput
                stored={stored}
                value={value}
                disabled={disabled}
                onChange={(event) => onChange(field.key, event.target.value)}
              />
            ) : (
              <TextInput
                mono
                type={field.type === "number" ? "number" : "text"}
                autoComplete="off"
                value={value}
                placeholder={
                  stored ? t("credential.keep") : t("credential.not_set")
                }
                disabled={disabled}
                onChange={(event) => onChange(field.key, event.target.value)}
              />
            )}
          </Field>
        );
      })}
    </Stack>
  );
}
