import { difference, endsWith, keys, map, startsWith } from "lodash";
import { describe, expect, it } from "vitest";

import { composeHostedStylesheet } from "./host-stylesheet";
import {
  PLUGIN_UI_HOST_THEME,
  PLUGIN_UI_ROLES_VERSION,
} from "./host-theme.generated";

// Core's `middleware/assets/plugin-ui/host-theme-roles.json`, version 1.
const CORE_ROLES_V1 = {
  colour: [
    "bg",
    "bg-soft",
    "bg-elevated",
    "surface",
    "fg",
    "fg-strong",
    "fg-muted",
    "fg-subtle",
    "fg-disabled",
    "accent",
    "accent-hover",
    "accent-active",
    "accent-subtle",
    "accent-fg",
    "accent-glow",
    "accent-glow-strong",
    "accent-glow-core",
    "border",
    "border-strong",
    "divider",
    "success",
    "warning",
    "danger",
    "danger-edge",
    "info",
  ],
  type: ["font-sans", "font-mono", "font-serif"],
  shape: [
    "radius-sm",
    "radius-md",
    "radius-lg",
    "shadow-sm",
    "shadow-md",
    "shadow-lg",
  ],
  layout: ["harness-admin-max-width", "harness-admin-padding"],
};

function declaredRoles(css: string): string[] {
  return map(
    [...css.matchAll(/^\s*--([a-z-]+):/gm)],
    (match) => match[1] ?? "",
  );
}

describe("plugin UI host theme", () => {
  it("targets roles version 1", () => {
    expect(PLUGIN_UI_ROLES_VERSION).toBe(1);
  });

  it("sets every role core lists", () => {
    const expected = keys(CORE_ROLES_V1).flatMap(
      (group) => CORE_ROLES_V1[group as keyof typeof CORE_ROLES_V1],
    );
    expect(difference(expected, declaredRoles(PLUGIN_UI_HOST_THEME))).toEqual(
      [],
    );
  });

  it("sets nothing core does not list", () => {
    const expected = keys(CORE_ROLES_V1).flatMap(
      (group) => CORE_ROLES_V1[group as keyof typeof CORE_ROLES_V1],
    );
    expect(difference(declaredRoles(PLUGIN_UI_HOST_THEME), expected)).toEqual(
      [],
    );
  });

  it("appends the theme after core's sheet", () => {
    const css = composeHostedStylesheet(":root { --bg: red; }\n");
    expect(startsWith(css, ":root { --bg: red; }")).toBe(true);
    expect(endsWith(css, PLUGIN_UI_HOST_THEME)).toBe(true);
  });

  it("loads the font from this origin", () => {
    expect(PLUGIN_UI_HOST_THEME).toContain('url("/fonts/');
  });
});
