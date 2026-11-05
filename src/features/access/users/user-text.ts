import type { useFormatter, useTranslations } from "next-intl";

type Translate = ReturnType<typeof useTranslations>;
type Formatter = ReturnType<typeof useFormatter>;

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(date: Date): number {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
}

export function providerLabel(provider: string, t: Translate): string {
  return t.has(`provider.${provider}`) ? t(`provider.${provider}`) : provider;
}

/** `heute 09:12`, `gestern 17:40`, `28.10. 08:02`. */
export function lastLoginText(
  iso: string | null,
  now: Date,
  t: Translate,
  format: Formatter,
): string {
  if (!iso) return t("time.never");
  const date = new Date(iso);
  const days = (startOfDay(now) - startOfDay(date)) / DAY_MS;
  const time = format.dateTime(date, { hour: "2-digit", minute: "2-digit" });
  if (days === 0) return t("time.today", { time });
  if (days === 1) return t("time.yesterday", { time });
  const day = format.dateTime(date, { day: "2-digit", month: "2-digit" });
  return `${day} ${time}`;
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 1024;

export function passwordError(password: string, t: Translate): string | null {
  if (password.length < PASSWORD_MIN) return t("validation.password_short");
  if (password.length > PASSWORD_MAX) return t("validation.password_long");
  return null;
}
