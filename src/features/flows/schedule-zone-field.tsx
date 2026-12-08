"use client";

import { useTranslations } from "next-intl";
import { useMemo } from "react";

import { Field, Select } from "@/components/ui";

import { KEEP_ZONE, zoneChoices } from "./cron";

/**
 * IANA zone of a cron trigger (Core ADR 0250); the kernel stores it per
 * expression. While the stored zone is unknown the field offers to keep it.
 */
export function ScheduleZoneField({
  value,
  onChange,
}: {
  /** An IANA name, or {@link KEEP_ZONE} while the stored zone is unknown. */
  value: string;
  onChange: (value: string) => void;
}) {
  const t = useTranslations("workflows");
  const keep = value === KEEP_ZONE;
  const options = useMemo(
    () => [
      ...(keep
        ? [{ value: KEEP_ZONE, label: t("designer.schedule_zone_keep") }]
        : []),
      ...zoneChoices(keep ? "UTC" : value).map((zone) => ({
        value: zone,
        label: zone,
        mono: true,
      })),
    ],
    [keep, t, value],
  );
  return (
    <Field
      label={t("designer.schedule_zone_label")}
      hint={
        keep
          ? t("designer.schedule_zone_keep_hint")
          : t("designer.schedule_zone_hint")
      }
    >
      <Select searchable value={value} onChange={onChange} options={options} />
    </Field>
  );
}
