import { NextIntlClientProvider } from "next-intl";
import { act, type ComponentProps, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import global from "../../../messages/de/global.json";
import plugins from "../../../messages/de/plugins.json";
import { SetupFieldsPane } from "./setup-fields-pane";

const intl: ComponentProps<typeof NextIntlClientProvider> = {
  locale: "de",
  messages: { plugins, global },
  children: null,
};
afterEach(() => {
  vi.unstubAllGlobals();
});

it.each([
  ["30 s", "wrong_type", "muss eine ganze Zahl sein"],
  ["0", "below_min", "muss mindestens 1 sein"],
])(
  "marks the rejected field for %s until edited",
  async (value, reason, message) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("fetch", async (_input: string, init?: RequestInit) =>
      init?.method === "PATCH"
        ? Response.json(
            {
              code: "runtime.setup_field_invalid",
              field: "timeout",
              reason,
              params: { min: "1" },
            },
            { status: 400 },
          )
        : Response.json({ keys: [], config_keys: [], config_values: {} }),
    );
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    await act(async () =>
      root.render(
        createElement(
          NextIntlClientProvider,
          intl,
          createElement(SetupFieldsPane, {
            pluginId: "fleet",
            onChanged: vi.fn(),
            fields: [
              { key: "timeout", type: "integer", label: { de: "Zeitlimit" } },
              {
                key: "location",
                type: "enum",
                label: { de: "Standort" },
                default: "cologne",
                enum: [
                  {
                    value: "cologne",
                    label: "Cologne",
                    label_localized: { de: "Köln" },
                  },
                ],
              },
            ],
          }),
        ),
      ),
    );
    expect(container.textContent).toContain("Standard Köln");
    const input = container.querySelector("input")!;
    function edit(text: string) {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(input, text);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
    act(() => edit(value));
    const save = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Speichern"),
    );
    await act(async () => save!.click());
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(container.textContent).toContain(message);
    act(() => edit("30"));
    expect(container.textContent).not.toContain(message);
    act(() => root.unmount());
    container.remove();
  },
);
