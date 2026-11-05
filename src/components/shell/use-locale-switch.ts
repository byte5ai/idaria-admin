"use client";

import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { useState, useTransition } from "react";

import { type Locale, LOCALE_COOKIE } from "@/i18n/locales";

const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function hasLocaleCookie() {
  return document.cookie
    .split(";")
    .some((entry) => entry.trim().startsWith(`${LOCALE_COOKIE}=`));
}

/** The chosen language in a cookie, or the browser's while there is none. */
export function useLocaleSwitch() {
  const locale = useLocale() as Locale;
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // Only the account panel shows this, and it renders in the browser alone.
  const [followsBrowser, setFollowsBrowser] = useState(
    () => typeof document === "undefined" || !hasLocaleCookie(),
  );

  const refresh = () => startTransition(() => router.refresh());

  const choose = (next: Locale) => {
    document.cookie = `${LOCALE_COOKIE}=${next};path=/;max-age=${COOKIE_MAX_AGE};samesite=lax`;
    setFollowsBrowser(false);
    refresh();
  };

  const setFollowBrowser = (follow: boolean) => {
    if (follow) {
      document.cookie = `${LOCALE_COOKIE}=;path=/;max-age=0;samesite=lax`;
      setFollowsBrowser(true);
      refresh();
    } else {
      choose(locale);
    }
  };

  return { locale, pending, followsBrowser, choose, setFollowBrowser };
}
