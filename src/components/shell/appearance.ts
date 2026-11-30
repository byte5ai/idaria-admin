import type { Appearance, PaletteName } from "@/lib/core/ui-prefs";

export type LightTemperature = 2700 | 4500 | 6500;

/**
 * The room behind the content is on by default and everyone can switch it off.
 * Translucency, the floating navigation and the separate switches for cone and
 * particles exist in development only: a production build ignores their cookies.
 */
export const DEV_EFFECTS = process.env.NODE_ENV === "development";

/** Per browser: the middleware stores nothing beyond palette and appearance. */
export const EFFECTS_COOKIE = "idaria_effects";
export const REDUCED_EFFECTS = "reduced";
export const TRANSPARENCY_COOKIE = "idaria_transparency";
export const FLOATING_NAV_COOKIE = "idaria_floating_nav";
export const CONE_COOKIE = "idaria_cone";
export const DUST_COOKIE = "idaria_dust";
export const EFFECT_ON = "on";
export const EFFECT_OFF = "off";

/**
 * Phones and tablets, where the room stutters: it stays off there and cannot be
 * switched on. Keep in step with the media block in globals.css.
 */
export const HANDHELD_QUERY = "(hover: none) and (pointer: coarse)";

export const LIGHT_TEMPERATURES: readonly LightTemperature[] = [
  2700, 4500, 6500,
];

/**
 * The middleware still stores the three palettes of the old UI. The design
 * replaced them with light temperatures, so each palette stands for one.
 */
const PALETTE_OF_LIGHT: Record<LightTemperature, PaletteName> = {
  2700: "atelier",
  4500: "lagoon",
  6500: "petrol",
};

export function paletteOfLight(light: LightTemperature): PaletteName {
  return PALETTE_OF_LIGHT[light];
}

/**
 * Each temperature means something, so the page picks it, not the person:
 * 2700 K for decisions and oversight, 6500 K for platform and developer work,
 * 4500 K for everything in between. First match wins.
 */
const LIGHT_BY_PATH: readonly (readonly [string, LightTemperature])[] = [
  ["/privacy", 2700],
  ["/flows/approvals", 2700],
  ["/system/usage", 2700],
  ["/access/audit", 2700],
  ["/access/credentials", 2700],
  ["/capabilities", 6500],
  ["/system", 6500],
  ["/workbench", 6500],
  ["/flows/workflows", 6500],
  ["/flows/webhooks", 6500],
  ["/flows/triggers", 2700],
  ["/knowledge/graph", 6500],
  ["/knowledge/lifecycle", 6500],
  ["/knowledge/priorities", 6500],
  ["/access/api-keys", 6500],
  ["/help", 6500],
];

export function lightForPath(pathname: string): LightTemperature {
  if (pathname === "/") return 2700;
  const match = LIGHT_BY_PATH.find(([prefix]) => pathname.startsWith(prefix));
  return match?.[1] ?? 4500;
}

/** `data-theme` of a brightness; `undefined` lets the system decide. */
export function themeAttribute(
  appearance: Appearance | "light" | "dark" | null,
): "day" | "night" | undefined {
  if (appearance === "light") return "day";
  return appearance === "dark" ? "night" : undefined;
}
