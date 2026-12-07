"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button, Checkbox, Field, Row, TextInput } from "@/components/ui";
import type { McpConfigField } from "@/lib/core/agent-builder";

import { envKeyProblem, newEnvField } from "./server-config-lib";

/**
 * #2414: declares a new environment variable on a stdio server. The field
 * joins the form above; its value is set there and everything is stored with
 * one save.
 */
export function EnvFieldAdder({
  taken,
  disabled,
  onAdd,
}: {
  taken: readonly string[];
  disabled: boolean;
  onAdd: (field: McpConfigField) => void;
}) {
  const t = useTranslations("mcp");
  const [key, setKey] = useState("");
  const [label, setLabel] = useState("");
  const [required, setRequired] = useState(false);
  const [secret, setSecret] = useState(true);
  const [touched, setTouched] = useState(false);

  const trimmed = key.trim();
  const problem = envKeyProblem(trimmed, taken);
  const shown = touched && problem !== "empty" ? problem : null;

  const add = () => {
    setTouched(true);
    if (problem) return;
    onAdd(newEnvField({ key: trimmed, label, required, secret }));
    setKey("");
    setLabel("");
    setRequired(false);
    setSecret(true);
    setTouched(false);
  };

  return (
    <Row gap={10} align="end">
      <Field
        label={t("config.new_key")}
        error={shown ? t(`config.key_${shown}`) : undefined}
        className="w-240"
      >
        <TextInput
          mono
          placeholder={t("config.new_key_placeholder")}
          value={key}
          disabled={disabled}
          onChange={(event) => {
            setKey(event.target.value);
            setTouched(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") add();
          }}
        />
      </Field>
      <Field label={t("config.new_label")} className="w-220">
        <TextInput
          placeholder={t("config.new_label_placeholder")}
          value={label}
          disabled={disabled}
          onChange={(event) => setLabel(event.target.value)}
        />
      </Field>
      <Checkbox
        label={t("config.new_required")}
        checked={required}
        disabled={disabled}
        onChange={(event) => setRequired(event.target.checked)}
      />
      <Checkbox
        label={t("config.secret")}
        checked={secret}
        disabled={disabled}
        onChange={(event) => setSecret(event.target.checked)}
      />
      <Button size={32} disabled={disabled || problem !== null} onClick={add}>
        {t("config.add")}
      </Button>
    </Row>
  );
}
