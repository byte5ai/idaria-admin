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
