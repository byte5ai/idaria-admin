import { NextIntlClientProvider } from "next-intl";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/core/api";

import global from "../../../messages/en/global.json";
import plugins from "../../../messages/en/plugins.json";
import { SourceErrorBlock } from "./plugin-text";

const intl = { locale: "en", messages: { global, plugins }, children: null };

function render(code: string, params = {}, status = 502) {
  const error = new ApiError(
    status,
    "error",
    JSON.stringify({ code, message: "raw detail", params }),
  );
  const root = document.createElement("div");
  root.innerHTML = renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      intl,
      createElement(SourceErrorBlock, { error, onRetry: () => {} }),
    ),
  );
  expect(root.querySelector("details")?.textContent).toContain("raw detail");
  expect(root.querySelector("details")?.textContent).toContain(code);
  expect(root.querySelector("button")).not.toBeNull();
  return root.querySelector('[role="alert"]')?.textContent ?? "";
}

describe("source errors", () => {
  it.each(["store.source_unavailable", "source_install.source_unavailable"])(
    "names affected sources for %s",
    (code) => {
      expect(render(code, { sources: "North, West" })).toContain("North, West");
    },
  );

  it("distinguishes integrity and network failures, including older kernels", () => {
    for (const prefix of ["plugin_source", "registry"]) {
      expect(render(prefix + ".sha256_mismatch")).toContain("checksum");
      expect(render(prefix + ".network")).toContain("availability");
    }
  });

  it("overrides both upload messages for a remote package", () => {
    const message = render("package.too_large", { maxBytes: "15728640" }, 413);
    expect(message).toContain("15 MiB");
    expect(message).not.toMatch(/upload|smaller file/i);
    expect(render("plugin_source.too_large")).not.toMatch(/NaN|upload/i);
  });
});
