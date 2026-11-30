import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { KINDS } from "./catalog-params";

function kindCatalog(locale: string): Record<string, string> {
  const file = path.join(process.cwd(), "messages", locale, "plugins.json");
  const json = JSON.parse(readFileSync(file, "utf8")) as {
    kind: Record<string, string>;
  };
  return json.kind;
}

describe("plugin kind labels", () => {
  it.each(["de", "en"])("label every kind the kernel knows (%s)", (locale) => {
    const catalog = kindCatalog(locale);
    expect(KINDS.filter((kind) => !catalog[kind])).toEqual([]);
  });
});
