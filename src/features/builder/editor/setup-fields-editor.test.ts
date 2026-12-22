/**
 * WUI-22 — a setup row shows its label and help in the UI locale; after a
 * language switch the drafts follow the new locale, so a blur never writes
 * the old locale's text into the new one.
 */
import { NextIntlClientProvider } from "next-intl";
import { act, type ComponentProps, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/core/api";

import de from "../../../../messages/de/builder.json";
import en from "../../../../messages/en/builder.json";
import { SetupFieldsEditor } from "./setup-fields-editor";
import { SpecSection } from "./spec-section";

const FIELD = {
  key: "api_key",
  label: "API key",
  label_localized: { en: "API key", de: "API-Schlüssel" },
  help_localized: { en: "From the admin page", de: "Aus der Admin-Seite" },
};

let root: Root;
let container: HTMLElement;

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function intlProps(
  locale: "de" | "en",
): ComponentProps<typeof NextIntlClientProvider> {
  // The editor is passed as the third argument of `createElement`, which
  // replaces the placeholder `children`.
  return {
    locale,
    messages: { builder: locale === "de" ? de : en },
    onError: () => undefined,
    children: null,
  };
}

function renderIn(locale: "de" | "en", onReplace: () => void) {
  root.render(
    createElement(
      NextIntlClientProvider,
      intlProps(locale),
      createElement(SetupFieldsEditor, {
        fields: [FIELD],
        providers: [],
        disabled: false,
        onReplace,
      }),
    ),
  );
}

const values = () =>
  [
    ...container.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
      "input, textarea",
    ),
  ].map((input) => input.value);

describe("setup row after a language switch", () => {
  it("shows both texts in the new locale and writes nothing", async () => {
    const onReplace = vi.fn();
    await act(async () => renderIn("de", onReplace));
    expect(values()).toEqual(
      expect.arrayContaining(["API-Schlüssel", "Aus der Admin-Seite"]),
    );
    await act(async () => renderIn("en", onReplace));
    expect(values()).toEqual(
      expect.arrayContaining(["API key", "From the admin page"]),
    );
    expect(values()).not.toContain("API-Schlüssel");
    expect(onReplace).not.toHaveBeenCalled();
  });
});

const workspace = vi.hoisted(() => ({
  draft: { spec: { setup_fields: [{ key: "base_url", type: "url" }] } },
  patchSpec: vi.fn(),
  reloadDraft: vi.fn(),
}));
vi.mock("../workspace-context", () => ({ useWorkspace: () => workspace }));

it("sends the original fields and reloads a conflicting setup edit without showing success", async () => {
  workspace.patchSpec.mockRejectedValueOnce(
    new ApiError(
      409,
      "conflict",
      JSON.stringify({ code: "builder.setup_fields_changed" }),
    ),
  );
  await act(async () =>
    root.render(
      createElement(
        NextIntlClientProvider,
        intlProps("en"),
        createElement(SpecSection),
      ),
    ),
  );
  const input = Array.from(container.querySelectorAll("input")).find(
    (el) => el.value === "base_url",
  )!;
  await act(async () => {
    input.focus();
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(input, "server_url");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => input.blur());
  expect(workspace.patchSpec).toHaveBeenCalledWith(
    [
      {
        op: "add",
        path: "/setup_fields",
        value: [{ key: "server_url", type: "url" }],
      },
    ],
    [{ key: "base_url", type: "url" }],
  );
  expect(workspace.reloadDraft).toHaveBeenCalledOnce();
  expect(container.querySelector('[role="alert"]')?.textContent).toBe(
    en.editor.setup.conflict,
  );
  expect(values()).toContain("base_url");
  expect(values()).not.toContain("server_url");
});
