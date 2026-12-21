import { createElement } from "react";
import { afterEach, expect, it, vi } from "vitest";

import { CatalogScreen } from "./catalog-screen";
import { installKernel, json, mount, unmount } from "./plugin-data/test-render";

vi.mock("next/navigation", () => ({
  usePathname: () => "/capabilities/plugins",
  useRouter: () => ({ replace: vi.fn() }),
}));
vi.mock("./profile-modal", () => ({ ProfileModal: () => "Choose profile" }));

afterEach(unmount);

it.each(["admin", "bundled"])(
  "checks the full catalog for %s installs when search returns nothing",
  async (origin) => {
    const calls = installKernel(({ url }) => {
      if (url.includes("/profiles/")) return json({ items: [{ id: "blank" }] });
      if (url.includes("search=")) return json({ items: [] });
      return json({
        items: [
          {
            id: "office",
            name: "Office",
            categories: [],
            install_state: "installed",
            install_origin: origin,
          },
        ],
      });
    });
    const root = await mount(
      createElement(CatalogScreen, {
        query: "unknown",
        kind: "all",
        source: undefined,
        highlight: undefined,
      }),
    );
    expect(calls.some(({ url }) => url.includes("search=unknown"))).toBe(true);
    expect(root.textContent?.includes("Choose profile")).toBe(
      origin === "bundled",
    );
  },
);
