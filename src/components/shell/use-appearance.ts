"use client";

import { useEffect, useSyncExternalStore } from "react";

import { getUiPrefs, putUiPrefs } from "@/lib/core/api";
import {
  type Appearance,
  isAppearance,
  UI_PREFS_COOKIE,
} from "@/lib/core/ui-prefs";

import {
  CONE_COOKIE,
  DUST_COOKIE,
  EFFECT_OFF,
  EFFECTS_COOKIE,
  HANDHELD_QUERY,
  LIGHT_TEMPERATURES,
  type LightTemperature,
  REDUCED_EFFECTS,
  themeAttribute,
  TRANSPARENCY_COOKIE,
  TRANSPARENCY_ON,
} from "./appearance";

const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
const DEFAULT_LIGHT: LightTemperature = 4500;

/** A choice made while the stored prefs load must not be overwritten. */
let userTouched = false;

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: [
      "data-theme",
      "data-light",
      "data-effects",
      "data-transparency",
      "data-cone",
      "data-dust",
    ],
  });
  return () => observer.disconnect();
}

export function readBrightness(): Appearance {
  const value = document.documentElement.getAttribute("data-theme");
  if (value === "day") return "light";
  return value === "night" ? "dark" : "system";
}

export function readLight(): LightTemperature {
  const value = Number(document.documentElement.getAttribute("data-light"));
  return LIGHT_TEMPERATURES.find((light) => light === value) ?? DEFAULT_LIGHT;
}

function applyBrightness(next: Appearance) {
  const root = document.documentElement;
  const attribute = themeAttribute(next);
  if (attribute) root.setAttribute("data-theme", attribute);
  else root.removeAttribute("data-theme");
}

/** Non-secret mirror the root layout reads, so the first paint is right. */
function writeCookie(appearance: Appearance) {
  const value = encodeURIComponent(JSON.stringify({ appearance }));
  const secure = window.location.protocol === "https:" ? ";secure" : "";
  document.cookie = `${UI_PREFS_COOKIE}=${value};path=/;max-age=${COOKIE_MAX_AGE};samesite=lax${secure}`;
}

function persist(appearance: Appearance) {
  userTouched = true;
  writeCookie(appearance);
  // Storing is best effort: the choice already holds for this browser.
  void putUiPrefs({ appearance }).catch(() => undefined);
}

export function useBrightness() {
  const brightness = useSyncExternalStore(
    subscribe,
    readBrightness,
    () => "system" as Appearance,
  );
  const setBrightness = (next: Appearance) => {
    applyBrightness(next);
    persist(next);
  };
  return [brightness, setBrightness] as const;
}

function writeFlagCookie(cookie: string, value: string, on: boolean) {
  const secure = window.location.protocol === "https:" ? ";secure" : "";
  const age = on ? COOKIE_MAX_AGE : 0;
  document.cookie = `${cookie}=${value};path=/;max-age=${age};samesite=lax${secure}`;
}

/** A per-browser switch: an attribute for now, a cookie for the first paint. */
function setFlag(
  attribute: string,
  cookie: string,
  value: string,
  on: boolean,
) {
  const root = document.documentElement;
  if (on) root.setAttribute(attribute, value);
  else root.removeAttribute(attribute);
  writeFlagCookie(cookie, value, on);
}

function readHandheld() {
  return window.matchMedia(HANDHELD_QUERY).matches;
}

/** Has no choice about effects: they stay off on this device. */
export function useHandheld() {
  return useSyncExternalStore(subscribe, readHandheld, () => false);
}

function readReducedEffects() {
  return (
    readHandheld() ||
    document.documentElement.getAttribute("data-effects") === REDUCED_EFFECTS
  );
}

/** Turns off the content cone and the translucent surfaces. */
export function useReducedEffects() {
  // Reduced until hydration: no phone starts the room for nothing.
  const reduced = useSyncExternalStore(
    subscribe,
    readReducedEffects,
    () => true,
  );
  const setReduced = (next: boolean) => {
    const root = document.documentElement;
    if (next) root.setAttribute("data-effects", REDUCED_EFFECTS);
    else root.removeAttribute("data-effects");
    writeFlagCookie(EFFECTS_COOKIE, EFFECT_OFF, next);
  };
  return [reduced, setReduced] as const;
}

function readTransparency() {
  return (
    document.documentElement.getAttribute("data-transparency") ===
    TRANSPARENCY_ON
  );
}

/** Surfaces are solid unless this is on. */
function useTransparency() {
  const on = useSyncExternalStore(subscribe, readTransparency, () => false);
  const setOn = (next: boolean) =>
    setFlag("data-transparency", TRANSPARENCY_COOKIE, TRANSPARENCY_ON, next);
  return [on, setOn] as const;
}

export type EffectsLevel = "off" | "standard" | "transparent";

/** The two flags as one choice; reduced effects always win in the CSS. */
export function useEffectsLevel() {
  const [reduced, setReduced] = useReducedEffects();
  const [transparency, setTransparency] = useTransparency();
  let level: EffectsLevel = "standard";
  if (reduced) level = "off";
  else if (transparency) level = "transparent";
  const setLevel = (next: EffectsLevel) => {
    setReduced(next === "off");
    setTransparency(next === "transparent");
  };
  return [level, setLevel] as const;
}

/** An effect that is on unless switched off, per browser. */
function useEffectSwitch(attribute: string, cookie: string) {
  const read = () =>
    document.documentElement.getAttribute(attribute) !== EFFECT_OFF;
  const on = useSyncExternalStore(subscribe, read, () => true);
  const setOn = (next: boolean) =>
    setFlag(attribute, cookie, EFFECT_OFF, !next);
  return [on, setOn] as const;
}

export function useLightCone() {
  return useEffectSwitch("data-cone", CONE_COOKIE);
}

export function useParticles() {
  return useEffectSwitch("data-dust", DUST_COOKIE);
}

/** The cookie may be stale or missing on a new device; the store decides. */
export function useStoredAppearance() {
  useEffect(() => {
    let cancelled = false;
    void getUiPrefs()
      .then((prefs) => {
        if (cancelled || userTouched) return prefs;
        const appearance = isAppearance(prefs.appearance)
          ? prefs.appearance
          : readBrightness();
        applyBrightness(appearance);
        writeCookie(appearance);
        return prefs;
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
}
