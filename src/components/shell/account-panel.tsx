"use client";

import { useFormatter, useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";

import {
  Button,
  InlineNotice,
  Segmented,
  type SegmentedOption,
  Status,
  Switch,
} from "@/components/ui";
import { type Locale, LOCALE_LABELS, LOCALES } from "@/i18n/locales";
import { cn } from "@/lib/cn";
import { ApiError, getAuthProviders, postAuthLogout } from "@/lib/core/api";
import { releaseChatCachesOnSignOut } from "@/lib/core/chat-cache-key";
import { resolveBrowserTimeZone } from "@/lib/core/time-zone";
import type { Appearance } from "@/lib/core/ui-prefs";
import { useResource } from "@/lib/use-resource";

import { DEV_EFFECTS } from "./appearance";
import { initialsOf } from "./nav";
import { useSession } from "./session-provider";
import { TopDialog } from "./top-dialog";
import {
  useBrightness,
  useFloatingNav,
  useHandheld,
  useLightCone,
  useParticles,
  useReducedEffects,
  useTransparency,
} from "./use-appearance";
import { useLocaleSwitch } from "./use-locale-switch";

const SEPARATED = "border-t border-t-line px-16 py-14";

/** Every line of the panel: what it is on the left, its value on the right. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-x-12">
      <span className="text-13 font-medium text-meta">{label}</span>
      {children}
    </div>
  );
}

function useTimeOf() {
  const format = useFormatter();
  return (timestamp: number) =>
    format.dateTime(new Date(timestamp), {
      hour: "2-digit",
      minute: "2-digit",
    });
}

function BrightnessChoice() {
  const t = useTranslations("account");
  const [brightness, setBrightness] = useBrightness();
  const options: SegmentedOption<Appearance>[] = [
    { value: "system", label: t("brightness.system") },
    { value: "light", label: t("brightness.day") },
    { value: "dark", label: t("brightness.night") },
  ];
  return (
    <Row label={t("label.brightness")}>
      <Segmented
        fill
        aria-label={t("label.brightness")}
        options={options}
        value={brightness}
        onChange={setBrightness}
      />
    </Row>
  );
}

function LanguageChoice() {
  const t = useTranslations("account");
  const { locale, pending, followsBrowser, choose, setFollowBrowser } =
    useLocaleSwitch();
  const options: SegmentedOption<Locale | "browser">[] = [
    { value: "browser", label: t("language.browser"), disabled: pending },
    ...LOCALES.map((value) => ({
      value,
      label: LOCALE_LABELS[value],
      disabled: pending,
    })),
  ];
  return (
    <Row label={t("label.language")}>
      <Segmented
        fill
        aria-label={t("label.language")}
        options={options}
        value={followsBrowser ? "browser" : locale}
        onChange={(next) => {
          if (next === "browser") setFollowBrowser(true);
          else choose(next);
        }}
      />
    </Row>
  );
}

function EffectsChoice() {
  const t = useTranslations("account");
  const [reduced, setReduced] = useReducedEffects();
  const options: SegmentedOption<"off" | "on">[] = [
    { value: "off", label: t("effects.off") },
    { value: "on", label: t("effects.on") },
  ];
  return (
    <Row label={t("label.effects")}>
      <Segmented
        fill
        aria-label={t("label.effects")}
        options={options}
        value={reduced ? "off" : "on"}
        onChange={(next) => setReduced(next === "off")}
      />
    </Row>
  );
}

function DevEffects() {
  const t = useTranslations("account");
  const [reduced] = useReducedEffects();
  const [transparency, setTransparency] = useTransparency();
  const [floatingNav, setFloatingNav] = useFloatingNav();
  const [cone, setCone] = useLightCone();
  const [particles, setParticles] = useParticles();
  if (reduced) return null;
  return (
    <div className={cn(SEPARATED, "flex flex-col gap-8")}>
      <Status tone="warn">{t("effects.dev_only")}</Status>
      <Row label={t("label.experience")}>
        <Switch
          aria-label={t("label.experience")}
          checked={floatingNav}
          onChange={setFloatingNav}
        />
      </Row>
      <Row label={t("label.transparency")}>
        <Switch
          aria-label={t("label.transparency")}
          checked={transparency}
          onChange={setTransparency}
        />
      </Row>
      <Row label={t("label.cone")}>
        <Switch
          aria-label={t("label.cone")}
          checked={cone}
          onChange={setCone}
        />
      </Row>
      <Row label={t("label.particles")}>
        <Switch
          aria-label={t("label.particles")}
          checked={particles}
          onChange={setParticles}
        />
      </Row>
    </div>
  );
}

function Facts() {
  const t = useTranslations("account");
  const timeOf = useTimeOf();
  const { identity } = useSession();
  const until = identity.kind === "authed" ? timeOf(identity.expiresAt) : null;
  const cap =
    identity.kind === "authed" && identity.renewableUntil !== null
      ? timeOf(identity.renewableUntil)
      : null;
  return (
    <>
      <Row label={t("label.time_zone")}>
        <span className="text-13 text-text">{resolveBrowserTimeZone()}</span>
      </Row>
      {until && (
        <Row label={t("label.session")}>
          <span className="text-13 text-text tabular-nums">
            {cap
              ? t("session.until_cap", { time: until, cap })
              : t("session.until", { time: until })}
          </span>
        </Row>
      )}
    </>
  );
}

function SignOut() {
  const t = useTranslations("account");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null | undefined>(undefined);

  const signOut = async () => {
    setBusy(true);
    setFailed(undefined);
    await postAuthLogout()
      .then((result) => {
        // #53 — the browser keeps no chat of anyone once signed out.
        releaseChatCachesOnSignOut();
        const idp = result.logout_urls.find((entry) => entry.url);
        window.location.href = idp ? idp.url : "/login";
        return result;
      })
      .catch((error: unknown) => {
        // A session that already ended is signed out all the same.
        if (error instanceof ApiError && error.status === 401) {
          releaseChatCachesOnSignOut();
          window.location.href = new URL("/login", window.location.origin).href;
          return;
        }
        // Without confirmation the session lives on, so no way to /login.
        setFailed(error instanceof ApiError ? error.code : null);
        setBusy(false);
      });
  };

  return (
    <>
      {failed !== undefined && (
        <InlineNotice tone="down" title={t("sign_out.failed_title")}>
          {t("sign_out.failed_body")}
        </InlineNotice>
      )}
      <Button icon="logout" loading={busy} onClick={() => void signOut()}>
        {failed === undefined
          ? t("button.sign_out")
          : t("button.sign_out_retry")}
      </Button>
    </>
  );
}

function Heading() {
  const { identity } = useSession();
  const providers = useResource(() => getAuthProviders(), []);
  if (identity.kind !== "authed") return null;
  const { user } = identity;
  const provider =
    providers.data?.providers.find((entry) => entry.id === user.provider)
      ?.displayName ?? user.provider;
  return (
    <div className="flex items-center gap-12 p-16">
      <span className="box-content inline-flex h-36 w-36 shrink-0 items-center justify-center rounded-[9px] bg-line-strong text-13 font-semibold text-ink">
        {initialsOf(user.display_name)}
      </span>
      <div className="flex min-w-0 flex-col">
        <span className="text-14 font-medium text-ink">
          {user.display_name}
        </span>
        <span className="text-12 break-words text-meta">
          {user.email} · {provider}
        </span>
      </div>
    </div>
  );
}

/** Who is signed in, three choices, two facts and the way out. */
export function AccountPanel({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("account");
  const handheld = useHandheld();
  return (
    <TopDialog
      open={open}
      onClose={onClose}
      label={t("title")}
      className="items-end justify-start px-16 pb-16 min-[820px]:pt-0 min-[820px]:pr-0 min-[820px]:pb-70 min-[820px]:pl-180"
    >
      <div className="max-h-[calc(100dvh-32px)] w-360 max-w-full overflow-y-auto rounded-panel border border-line-strong bg-lit shadow-lit">
        <Heading />
        <div className={cn(SEPARATED, "flex flex-col gap-8")}>
          <BrightnessChoice />
          <LanguageChoice />
          {!handheld && <EffectsChoice />}
        </div>
        {DEV_EFFECTS && <DevEffects />}
        <div className={cn(SEPARATED, "flex flex-col gap-6")}>
          <Facts />
          <div className="mt-8 flex flex-col gap-10">
            <SignOut />
          </div>
        </div>
      </div>
    </TopDialog>
  );
}
