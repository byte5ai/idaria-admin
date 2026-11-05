import "@fontsource-variable/geist-mono";
import "./globals.css";

import type { Metadata } from "next";
import { cookies } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTimeZone, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import {
  CONE_COOKIE,
  DUST_COOKIE,
  EFFECT_OFF,
  EFFECTS_COOKIE,
  EFFECTS_ON,
  REDUCED_EFFECTS,
  ROOM_EFFECTS,
  themeAttribute,
  TRANSPARENCY_COOKIE,
  TRANSPARENCY_ON,
} from "@/components/shell/appearance";
import { RootEffects } from "@/components/shell/root-effects";
import { parseUiPrefsCookie, UI_PREFS_COOKIE } from "@/lib/core/ui-prefs";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shell");
  return {
    title: { default: t("meta.title"), template: `%s · ${t("meta.title")}` },
    description: t("meta.description"),
  };
}

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [locale, timeZone, jar] = await Promise.all([
    getLocale(),
    getTimeZone(),
    cookies(),
  ]);
  // From the cookie, so the very first paint has the right brightness.
  const { theme } = parseUiPrefsCookie(jar.get(UI_PREFS_COOKIE)?.value);
  return (
    <html
      lang={locale}
      data-theme={themeAttribute(theme)}
      data-effects={
        ROOM_EFFECTS && jar.get(EFFECTS_COOKIE)?.value === EFFECTS_ON
          ? undefined
          : REDUCED_EFFECTS
      }
      data-cone={
        jar.get(CONE_COOKIE)?.value === EFFECT_OFF ? EFFECT_OFF : undefined
      }
      data-dust={
        jar.get(DUST_COOKIE)?.value === EFFECT_OFF ? EFFECT_OFF : undefined
      }
      data-transparency={
        jar.get(TRANSPARENCY_COOKIE)?.value === TRANSPARENCY_ON
          ? TRANSPARENCY_ON
          : undefined
      }
      data-timezone={timeZone}
      suppressHydrationWarning
    >
      <body>
        <NextIntlClientProvider>
          <RootEffects />
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
