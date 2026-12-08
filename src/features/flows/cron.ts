export type ScheduleMode =
  "hourly" | "daily" | "weekly" | "monthly" | "advanced";

export type CronParts = {
  mode: ScheduleMode;
  minute: number;
  hour: number;
  dayOfMonth: number;
  /** 0 Sunday … 6 Saturday. */
  dayOfWeek: number;
  raw: string;
};

const DEFAULTS: CronParts = {
  mode: "daily",
  minute: 0,
  hour: 9,
  dayOfMonth: 1,
  dayOfWeek: 1,
  raw: "0 9 * * *",
};

const numeric = (field: string): number | null =>
  /^\d+$/.test(field) ? Number(field) : null;

/** Best-effort parse into a known preset; anything else is `advanced`. */
export function parseCron(cron: string): CronParts {
  const raw = (cron ?? "").trim();
  if (!raw) return { ...DEFAULTS };
  const fields = raw.split(/\s+/);
  if (fields.length !== 5) return { ...DEFAULTS, mode: "advanced", raw };
  const [min = "", hr = "", dom = "", mon = "", dow = ""] = fields;
  if (min === "0" && hr === "*" && dom === "*" && mon === "*" && dow === "*") {
    return { ...DEFAULTS, mode: "hourly", raw };
  }
  const minute = numeric(min);
  const hour = numeric(hr);
  if (minute === null || hour === null || mon !== "*") {
    return { ...DEFAULTS, mode: "advanced", raw };
  }
  if (dom === "*" && dow === "*") {
    return { ...DEFAULTS, mode: "daily", minute, hour, raw };
  }
  const dayOfWeek = numeric(dow);
  if (dom === "*" && dayOfWeek !== null && dayOfWeek <= 7) {
    return {
      ...DEFAULTS,
      mode: "weekly",
      minute,
      hour,
      dayOfWeek: dayOfWeek % 7,
      raw,
    };
  }
  const dayOfMonth = numeric(dom);
  if (dayOfMonth !== null && dow === "*") {
    return { ...DEFAULTS, mode: "monthly", minute, hour, dayOfMonth, raw };
  }
  return { ...DEFAULTS, mode: "advanced", raw };
}

export function buildCron(parts: CronParts): string {
  const { minute, hour, dayOfMonth, dayOfWeek, mode, raw } = parts;
  if (mode === "hourly") return "0 * * * *";
  if (mode === "daily") return `${minute} ${hour} * * *`;
  if (mode === "weekly") return `${minute} ${hour} * * ${dayOfWeek}`;
  if (mode === "monthly") return `${minute} ${hour} ${dayOfMonth} * *`;
  return raw;
}

export function clockTime(parts: Pick<CronParts, "hour" | "minute">): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(parts.hour)}:${pad(parts.minute)}`;
}

/** Reads `09:00`. Returns null while the text is not a time yet. */
export function parseClock(
  text: string,
): Pick<CronParts, "hour" | "minute"> | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour <= 23 && minute <= 59 ? { hour, minute } : null;
}

type Translate = (
  key: string,
  values?: Record<string, string | number>,
) => string;

/** Sentence: „Jeden Montag um 09:00“. */
export function describeCron(cron: string, t: Translate): string {
  const parts = parseCron(cron);
  const time = clockTime(parts);
  const { mode, dayOfMonth, dayOfWeek } = parts;
  if (mode === "hourly") return t("schedule.preview_hourly");
  if (mode === "daily") return t("schedule.preview_daily", { time });
  if (mode === "weekly") {
    const day = t(`schedule.weekday_${dayOfWeek}`);
    return t("schedule.preview_weekly", { day, time });
  }
  if (mode === "monthly") {
    return t("schedule.preview_monthly", { day: dayOfMonth, time });
  }
  return t("schedule.preview_advanced");
}

/** Table form: „Mo 08:00“. Null when only the expression can say it. */
export function shortCron(cron: string, t: Translate): string | null {
  const parts = parseCron(cron);
  const time = clockTime(parts);
  const { mode, dayOfMonth, dayOfWeek } = parts;
  if (mode === "hourly") return t("schedule.short_hourly");
  if (mode === "daily") return t("schedule.short_daily", { time });
  if (mode === "weekly") {
    return t("schedule.short_weekly", {
      day: t(`schedule.weekday_short_${dayOfWeek}`),
      time,
    });
  }
  if (mode === "monthly") {
    return t("schedule.short_monthly", { day: dayOfMonth, time });
  }
  return null;
}

/** Time zone per cron string, as the server stores it with the schedule. */
export type ScheduleZones = Readonly<Record<string, string>>;

/** The kernel runs a schedule without a stored zone in UTC. */
export const DEFAULT_SCHEDULE_ZONE = "UTC";

export function scheduleZoneMap(
  schedules: ReadonlyArray<{ cron: string; timezone: string }> | undefined,
): ScheduleZones {
  return Object.fromEntries(
    (schedules ?? []).map((item) => [item.cron.trim(), item.timezone]),
  );
}

export function zoneForCron(zones: ScheduleZones, cron: string): string {
  return zones[cron.trim()] ?? DEFAULT_SCHEDULE_ZONE;
}

/**
 * The zone a loaded cron trigger is edited in: the one its graph names, else
 * the stored one. Null while the stored zones are unknown (a handoff whose
 * slug could not be looked up), so a republish does not overwrite them. The
 * UI expects a kernel with zone support (Core #2565); the admin pin in the
 * core keeps both in step.
 */
export function initialZone(
  named: string | null,
  cron: string,
  zones: ScheduleZones | null,
): string | null {
  if (named) return named;
  if (!zones) return null;
  return zoneForCron(zones, cron);
}

/** Choices for the zone picker: UTC first, the current value always present. */
export function zoneChoices(
  current: string,
  supported: readonly string[] = supportedZones(),
): string[] {
  const rest = supported.filter((zone) => zone !== DEFAULT_SCHEDULE_ZONE);
  const list = [DEFAULT_SCHEDULE_ZONE, ...rest];
  return list.includes(current) ? list : [current, ...list];
}

/** Field value for „keep the stored zone“: nothing is sent. */
export const KEEP_ZONE = "";

/** What the picker shows: the chosen zone, the stored one, or „keep“. */
export function zoneFieldValue(
  timezone: string | null,
  zones: ScheduleZones | null,
  cron: string,
): string {
  if (timezone) return timezone;
  return zones ? zoneForCron(zones, cron) : KEEP_ZONE;
}

/** The trigger's zone for a picked field value; „keep“ sends nothing. */
export function zoneFromField(value: string): string | null {
  return value === KEEP_ZONE ? null : value;
}

function supportedZones(): string[] {
  const intl = Intl as { supportedValuesOf?: (key: string) => string[] };
  // Engines without `Intl.supportedValuesOf` (before 2022) get UTC and the
  // current zone only; the kernel still checks every name.
  return intl.supportedValuesOf?.("timeZone") ?? [];
}
