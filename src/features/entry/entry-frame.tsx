"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { DustField } from "@/components/shell/dust-field";
import { useLocaleSwitch } from "@/components/shell/use-locale-switch";
import { Button, Cone, Mark } from "@/components/ui";
import { LOCALE_LABELS, LOCALES } from "@/i18n/locales";

import { ConeShader } from "./cone-shader";

/** The login cone stands still at its full width. */
const LOGIN_CONE = { current: { open: 1, swing: 0 } };

function LanguageButtons() {
  const { locale, pending, choose } = useLocaleSwitch();
  return (
    <div className="flex items-center gap-4">
      {LOCALES.map((value) => (
        <Button
          key={value}
          size={32}
          variant={value === locale ? "secondary" : "ghost"}
          aria-pressed={value === locale}
          disabled={pending}
          onClick={() => {
            if (value !== locale) choose(value);
          }}
        >
          {LOCALE_LABELS[value]}
        </Button>
      ))}
    </div>
  );
}

/** Heading of the entry pages. */
export function EntryHeading({
  eyebrow,
  title,
  children,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-10">
      {eyebrow && <span className="text-13 text-meta">{eyebrow}</span>}
      <h1 className="m-0 text-44 leading-[1.2] font-light tracking-[-0.5px] text-ink">
        {title}
      </h1>
      {children && (
        <p className="m-0 text-15 leading-[1.5] text-text">{children}</p>
      )}
    </div>
  );
}

/** The empty room of login and first setup, with the cone. */
export function EntryFrame({
  footer,
  children,
}: {
  footer: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations("shell");
  return (
    <div className="relative grid min-h-dvh w-full grid-rows-[1fr_auto_1fr] overflow-hidden bg-ground">
      <Cone variant="page" />
      <ConeShader />
      <DustField entry cone={LOGIN_CONE} />
      <header className="relative flex flex-wrap items-center justify-between gap-12 self-start px-32 py-24">
        <span className="inline-flex items-center gap-8 text-ink">
          <Mark size={18} />
          <span className="text-15 font-medium text-ink font-stretch-[108%]">
            omadia
          </span>
          <span className="text-15 font-light text-meta">
            {t("brand.suffix")}
          </span>
        </span>
        <LanguageButtons />
      </header>
      <main className="relative flex justify-center px-24 py-32">
        <div className="flex w-full max-w-400 flex-col gap-24">{children}</div>
      </main>
      <footer className="relative flex flex-wrap justify-center gap-18 self-end px-24 pt-0 pb-28 text-13 text-meta">
        {footer}
      </footer>
    </div>
  );
}
