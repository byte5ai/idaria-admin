"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Code,
  Field,
  Row,
  Segmented,
  Select,
  Stack,
  TextInput,
} from "@/components/ui";

import {
  buildCron,
  clockTime,
  type CronParts,
  describeCron,
  parseClock,
  parseCron,
  type ScheduleMode,
} from "./cron";

const MODES: readonly ScheduleMode[] = [
  "hourly",
  "daily",
  "weekly",
  "monthly",
  "advanced",
];

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0];

export type ScheduleBuilderProps = {
  value: string;
  onChange: (cron: string) => void;
};

/** Cron without the syntax. Round-trips the same string the trigger stores. */
export function ScheduleBuilder({ value, onChange }: ScheduleBuilderProps) {
  const t = useTranslations("workflows");
  const [parts, setParts] = useState<CronParts>(() => parseCron(value));
  const [time, setTime] = useState(() => clockTime(parts));
  const [seen, setSeen] = useState(value);

  // Adopt a value that changed from outside, for example a loaded workflow.
  if (value !== seen) {
    setSeen(value);
    if (buildCron(parts).trim() !== (value ?? "").trim()) {
      const next = parseCron(value);
      setParts(next);
      setTime(clockTime(next));
    }
  }

  const update = (next: CronParts) => {
    const cron = buildCron(next);
    setParts(next);
    setSeen(cron);
    onChange(cron);
  };

  const changeMode = (mode: ScheduleMode) => {
    if (mode === "advanced") {
      update({ ...parts, mode, raw: buildCron(parts) });
      return;
    }
    const base = parts.mode === "advanced" ? parseCron(parts.raw) : parts;
    const next = { ...base, mode };
    setTime(clockTime(next));
    update(next);
  };

  const changeTime = (text: string) => {
    setTime(text);
    const clock = parseClock(text);
    if (clock) update({ ...parts, ...clock });
  };

  const timed =
    parts.mode === "daily" ||
    parts.mode === "weekly" ||
    parts.mode === "monthly";

  return (
    <Stack>
      <Segmented
        aria-label={t("schedule.mode")}
        value={parts.mode}
        onChange={changeMode}
        options={MODES.map((mode) => ({
          value: mode,
          label: t(`schedule.mode_${mode}`),
        }))}
      />
      {(timed || parts.mode === "advanced") && (
        <Row gap={12} align="end">
          {parts.mode === "weekly" && (
            <Field label={t("schedule.weekday")}>
              <Select
                className="w-180"
                value={String(parts.dayOfWeek)}
                onChange={(day) => update({ ...parts, dayOfWeek: Number(day) })}
                options={WEEKDAYS.map((day) => ({
                  value: String(day),
                  label: t(`schedule.weekday_${day}`),
                }))}
              />
            </Field>
          )}
          {parts.mode === "monthly" && (
            <Field label={t("schedule.day_of_month")}>
              <TextInput
                className="w-120"
                inputMode="numeric"
                value={String(parts.dayOfMonth)}
                onChange={(event) => {
                  const day = Number.parseInt(event.target.value, 10);
                  if (Number.isFinite(day)) {
                    update({
                      ...parts,
                      dayOfMonth: Math.min(31, Math.max(1, day)),
                    });
                  }
                }}
              />
            </Field>
          )}
          {timed && (
            <Field
              label={t("schedule.time")}
              error={parseClock(time) ? undefined : t("schedule.time_invalid")}
            >
              <TextInput
                mono
                className="w-120"
                placeholder="09:00"
                value={time}
                onChange={(event) => changeTime(event.target.value)}
              />
            </Field>
          )}
          {parts.mode === "advanced" && (
            <Field label={t("schedule.raw")} hint={t("schedule.raw_hint")}>
              <TextInput
                mono
                className="w-220"
                placeholder="0 9 * * 1"
                value={parts.raw}
                onChange={(event) =>
                  update({ ...parts, raw: event.target.value })
                }
              />
            </Field>
          )}
        </Row>
      )}
      <Row gap={12}>
        <span className="text-15 text-ink">{describeCron(value, t)}</span>
        <Code size={13} color="text">
          {buildCron(parts)}
        </Code>
      </Row>
    </Stack>
  );
}
