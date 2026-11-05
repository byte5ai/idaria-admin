"use client";

import { usePathname, useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { useEffect } from "react";

import {
  isValidTimeZone,
  resolveBrowserTimeZone,
  TIME_ZONE_COOKIE,
} from "@/lib/core/time-zone";

import { pushDesktopUiLocale, signalDesktopUiReady } from "./desktop-shell";

const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function readTimeZoneCookie() {
  for (const entry of document.cookie.split(";")) {
    const [name, ...rest] = entry.trim().split("=");
    if (name === TIME_ZONE_COOKIE) return decodeURIComponent(rest.join("="));
  }
  return null;
}

function writeTimeZoneCookie(zone: string) {
  const secure = window.location.protocol === "https:" ? ";secure" : "";
  document.cookie = `${TIME_ZONE_COOKIE}=${encodeURIComponent(zone)};path=/;max-age=${COOKIE_MAX_AGE};samesite=lax${secure}`;
}

/**
 * Headless parts of the frame: the browser's time zone reaches the server by
 * cookie, and the desktop shell learns the language, then that the UI stands.
 */
export function RootEffects() {
  const router = useRouter();
  const locale = useLocale();
  const pathname = usePathname();
  const selfReporting = pathname === "/login" || pathname === "/setup";

  useEffect(() => {
    const zone = resolveBrowserTimeZone();
    if (!isValidTimeZone(zone)) return;
    writeTimeZoneCookie(zone);
    // Without the write sticking, a refresh would repeat on every mount.
    if (readTimeZoneCookie() !== zone) return;
    if (document.documentElement.dataset.timezone !== zone) router.refresh();
  }, [router]);

  // Order matters: the shell's ready handler reads the language.
  useEffect(() => {
    pushDesktopUiLocale(locale);
  }, [locale]);

  useEffect(() => {
    if (!selfReporting) signalDesktopUiReady();
  }, [selfReporting]);

  return null;
}
