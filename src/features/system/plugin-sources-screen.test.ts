import { NextIntlClientProvider } from "next-intl";
import { createElement } from "react";
import { afterEach, expect, it, vi } from "vitest";

import de from "../../../messages/de/system_plugin_sources.json";
import {
  button,
  click,
  installKernel,
  json,
  mount,
  type,
  unmount,
} from "../plugins/plugin-data/test-render";
import { PluginSourcesScreen } from "./plugin-sources-screen";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/system/plugin-sources",
  useRouter: () => ({ push: vi.fn() }),
}));

afterEach(unmount);

it("clears the rejected source name when the administrator corrects it", async () => {
  installKernel(({ method }) =>
    method === "POST"
      ? json({ code: "source_config.invalid_name" }, 400)
      : json({ sources: [] }),
  );
  const intl = {
    locale: "de",
    messages: { system_plugin_sources: de },
    children: null,
  };
  const root = await mount(
    createElement(
      NextIntlClientProvider,
      intl,
      createElement(PluginSourcesScreen),
    ),
  );
  const [name, url] = root.querySelectorAll("input");
  expect(url.placeholder).toBe("https://registry.idaria.ai");
  await type(name, "bad name");
  await type(url, "https://mirror.example");
  await click(button(root, de.button.add));
  expect(root.textContent).toContain(de.error.invalid_name);
  await type(name, "mirror");
  expect(root.textContent).not.toContain(de.error.invalid_name);
});
