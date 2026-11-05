"use client";

import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";

import { TextInput } from "./text-input";

const MASK = "••••••••••••";

export type SecretInputProps = Omit<
  ComponentProps<typeof TextInput>,
  "type" | "icon" | "mono" | "defaultValue"
> & {
  /** A value exists in the vault. Secrets are never read back, only marked. */
  stored?: boolean;
  /** Overrides „gespeichert, zum Überschreiben neu eingeben“. */
  storedLabel?: string;
};

/** Empty when stored: typing replaces the secret, leaving it empty keeps it. */
export function SecretInput({
  stored,
  storedLabel,
  placeholder,
  autoComplete = "new-password",
  ...rest
}: SecretInputProps) {
  const t = useTranslations("global");
  return (
    <>
      <TextInput
        type="password"
        icon="lock"
        autoComplete={autoComplete}
        placeholder={placeholder ?? (stored ? MASK : undefined)}
        {...rest}
      />
      {stored && (
        <span className="text-13 text-meta">
          {storedLabel ?? t("field.secret_stored")}
        </span>
      )}
    </>
  );
}
