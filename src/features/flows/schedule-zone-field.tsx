"use client";

import { useTranslations } from "next-intl";
import { useMemo } from "react";

import { Field, Select } from "@/components/ui";

import { zoneChoices } from "./cron";

/** IANA zone of a cron trigger (Core ADR 0250); the kernel stores it per expression. */
export function ScheduleZoneField({
  value,
  onChange,
}: {
  value: string;
  onChange: (zone: string) => void;
}) {
  const t = useTranslations("workflows");
  const options = useMemo(
    () =>
      zoneChoices(value).map((zone) => ({
        value: zone,
        label: zone,
        mono: true,
      })),
    [value],
  );
  return (
    <Field
      label={t("designer.schedule_zone_label")}
      hint={t("designer.schedule_zone_hint")}
    >
      <Select searchable value={value} onChange={onChange} options={options} />
    </Field>
  );
}
