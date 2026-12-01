import { readFileSync, writeFileSync } from "node:fs";

const tokens = JSON.parse(readFileSync("design/tokens.json", "utf8"));

function resolve(value, theme) {
  return typeof value === "string" ? value : (value[theme] ?? value.night);
}

function block(theme) {
  const lines = tokens.color.tokens.map(
    (token) => `  --${token.name}: ${resolve(token.value, theme)};`,
  );
  for (const token of tokens.shadow.tokens) {
    lines.push(`  --${token.name}: ${resolve(token.value, theme)};`);
  }
  return lines.join("\n");
}

const shared = [...tokens.opacity.tokens]
  .map((token) => `  --${token.name}: ${token.value};`)
  .join("\n");

const css = `/* Generated from design/tokens.json (npm run tokens). Do not edit by hand. */
:root {
${shared}
${block("night")}
  color-scheme: dark;
}

@media (prefers-color-scheme: light) {
  :root:not([data-theme="night"]) {
${block("day")
  .split("\n")
  .map((line) => `  ${line}`)
  .join("\n")}
    color-scheme: light;
  }
}

:root[data-theme="day"] {
${block("day")}
  color-scheme: light;
}
`;

writeFileSync("src/app/tokens.css", css);

/*
 * Host theme for plugin UIs (core ADR 0367). Core serves the plugin
 * stylesheet with its own fallback values; this block sets the role
 * variables core lists in `middleware/assets/plugin-ui/host-theme-roles.json`
 * (version 1) from our tokens. The route under
 * `src/app/bot-api/%5Fharness/` appends it to core's sheet. Values use
 * `light-dark(day, night)` because a plugin frame switches day and night
 * through `color-scheme`, not through `data-theme="day|night"`.
 */
const PLUGIN_UI_ROLES_VERSION = 1;

const colorToken = new Map(
  tokens.color.tokens.map((token) => [token.name, token.value]),
);
const radiusToken = new Map(
  tokens.radius.tokens.map((token) => [token.name, token.value]),
);
const shadowToken = new Map(
  tokens.shadow.tokens.map((token) => [token.name, token.value]),
);

function lightDark(name) {
  const value = colorToken.get(name);
  if (value === undefined)
    throw new Error(`build-tokens: no colour token "${name}"`);
  if (typeof value === "string") return value;
  return `light-dark(${value.day}, ${value.night})`;
}

/** `shadow-lit` is `none` at night; light-dark() only fits a shadow's colour. */
function litShadow() {
  const value = shadowToken.get("shadow-lit");
  const day = typeof value === "string" ? value : value.day;
  const night = typeof value === "string" ? value : value.night;
  if (day === "none") return "none";
  if (night !== "none") return day;
  return day.replace(
    /rgba?\([^)]*\)/,
    (color) => `light-dark(${color}, transparent)`,
  );
}

const shadow = litShadow();
const radius = (name) => radiusToken.get(name);

const roles = {
  // Colour. The frame sits on a `surface` pane; fields and hover are lit.
  bg: lightDark("surface"),
  "bg-soft": lightDark("lit"),
  "bg-elevated": lightDark("lit"),
  surface: lightDark("surface"),
  fg: lightDark("text"),
  "fg-strong": lightDark("ink"),
  "fg-muted": lightDark("meta"),
  "fg-subtle": lightDark("dim"),
  "fg-disabled": lightDark("dim"),
  // No accent colour in this design: emphasis is light, the one main action is `primary`.
  accent: lightDark("primary"),
  "accent-hover": lightDark("ink"),
  "accent-active": lightDark("ink"),
  "accent-subtle": lightDark("focus-ring"),
  "accent-fg": lightDark("on-primary"),
  "accent-glow": "transparent",
  "accent-glow-strong": "transparent",
  "accent-glow-core": "transparent",
  border: lightDark("line"),
  "border-strong": lightDark("line-strong"),
  divider: lightDark("line"),
  success: lightDark("status-success"),
  warning: lightDark("status-warning"),
  danger: lightDark("status-danger"),
  "danger-edge": lightDark("status-danger"),
  info: lightDark("text"),
  // Type.
  "font-sans": tokens.type.families.sans,
  "font-mono": tokens.type.families.mono,
  "font-serif": tokens.type.families.sans,
  // Shape.
  "radius-sm": radius("radius-control"),
  "radius-md": radius("radius-control"),
  "radius-lg": radius("radius-panel"),
  "shadow-sm": shadow,
  "shadow-md": shadow,
  "shadow-lg": shadow,
  // Layout: content fills the frame, the shell owns the page title.
  "harness-admin-max-width": "none",
  "harness-admin-padding": "20px",
};

const fontFaces = tokens.type.fonts
  .map(
    (font) => `@font-face {
  font-family: "${font.family}";
  src: url("/${font.file}") format("woff2");
  font-weight: ${font.weight};
  font-style: ${font.style};
  font-display: swap;
}`,
  )
  .join("\n");

const hostTheme = `/* idaria-admin host theme for plugin UIs, roles v${PLUGIN_UI_ROLES_VERSION} (core ADR 0367). Generated from design/tokens.json (npm run tokens). */
${fontFaces}
:root,
:root[data-palette] {
${Object.entries(roles)
  .map(([role, value]) => `  --${role}: ${value};`)
  .join("\n")}
}
`;

writeFileSync(
  "src/features/plugin-ui/host-theme.generated.ts",
  `// Generated from design/tokens.json (npm run tokens). Do not edit by hand.
export const PLUGIN_UI_ROLES_VERSION = ${PLUGIN_UI_ROLES_VERSION};

export const PLUGIN_UI_HOST_THEME =
  ${JSON.stringify(hostTheme)};
`,
);
