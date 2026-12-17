"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Field, TextInput } from "@/components/ui";

import {
  DURATION_UNITS,
  type DurationUnit,
  parseDuration,
  serializeDuration,
} from "./duration";

export type DurationFieldProps = {
  label: string;
  value: string;
  onChange: (iso: string) => void;
};

/** Number plus unit, stored as ISO-8601. Foreign values stay raw and editable. */
export function DurationField({ label, value, onChange }: DurationFieldProps) {
  const t = useTranslations("workflows");
  const parsed = parseDuration(value);
  const [unit, setUnit] = useState<DurationUnit>(parsed?.unit ?? "hours");
  const shownUnit = parsed?.unit ?? unit;

  if (value.trim().length > 0 && !parsed) {
    return (
      <Field label={label} hint={t("duration.raw_hint")}>
        <TextInput
          mono
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </Field>
    );
  }

  return (
    <Field label={label}>
      <TextInput
        inputMode="numeric"
        value={parsed ? String(parsed.amount) : ""}
        onChange={(event) => {
          const amount = Number.parseInt(event.target.value, 10);
          onChange(
            Number.isFinite(amount) ? serializeDuration(amount, shownUnit) : "",
          );
        }}
        trailing={
          <select
            aria-label={t("duration.unit")}
            className="cursor-pointer appearance-none border-0 bg-transparent text-right text-12 text-meta outline-none hover:text-ink"
            value={shownUnit}
            onChange={(event) => {
              const next = event.target.value as DurationUnit;
              setUnit(next);
              if (parsed) onChange(serializeDuration(parsed.amount, next));
            }}
          >
            {DURATION_UNITS.map((item) => (
              <option key={item} value={item}>
                {t(`duration.${item}`)}
              </option>
            ))}
          </select>
        }
      />
    </Field>
  );
}
