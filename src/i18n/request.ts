import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";

import {
  parseTimeZoneCookie,
  serverFallbackTimeZone,
  TIME_ZONE_COOKIE,
} from "@/lib/core/time-zone";

import { DEFAULT_LOCALE, type Locale, LOCALE_COOKIE, LOCALES } from "./locales";

function isLocale(value: unknown): value is Locale {
  return (
    typeof value === "string" && (LOCALES as readonly string[]).includes(value)
  );
}

/** `WEB_AUTO_DETECT_LOCALE=false` (or `0`, `no`) turns the Accept-Language
 *  detection off: reproducible tests, demos, single-language deployments. */
function autoDetectEnabled(): boolean {
  const raw = process.env["WEB_AUTO_DETECT_LOCALE"]?.toLowerCase().trim();
  if (raw === undefined || raw === "") return true;
  return raw !== "false" && raw !== "0" && raw !== "no";
}

function fromAcceptLanguage(header: string | null): Locale | undefined {
  if (!header || !autoDetectEnabled()) return undefined;
  const tags = header
    .split(",")
    .map((part) => {
      const [tag, q] = part.trim().split(";q=");
      return { tag: tag?.toLowerCase().split("-")[0], q: Number(q ?? 1) };
    })
    .sort((a, b) => b.q - a.q);
  return tags.find((entry) => isLocale(entry.tag))?.tag as Locale | undefined;
}

/** One namespace per file: messages/<locale>/<namespace>.json. */
async function loadMessages(locale: Locale) {
  const dir = path.join(process.cwd(), "messages", locale);
  const files = await readdir(dir);
  const entries = await Promise.all(
    files
      .filter((file) => file.endsWith(".json"))
      .map(async (file) => {
        const raw = await readFile(path.join(dir, file), "utf8");
        return [file.replace(/\.json$/, ""), JSON.parse(raw)] as const;
      }),
  );
  return Object.fromEntries(entries);
}

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const stored = cookieStore.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(stored)
    ? stored
    : (fromAcceptLanguage(headerStore.get("accept-language")) ??
      DEFAULT_LOCALE);
  return {
    locale,
    messages: await loadMessages(locale),
    timeZone:
      parseTimeZoneCookie(cookieStore.get(TIME_ZONE_COOKIE)?.value) ??
      serverFallbackTimeZone({ TZ: process.env["TZ"] }),
    // A missing key must not take the page down.
    onError: () => undefined,
    getMessageFallback: ({ namespace, key }) =>
      namespace ? `${namespace}.${key}` : key,
  };
});
