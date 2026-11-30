import { describe, expect, it } from "vitest";

import { guardedNavigation } from "./leave-guard";

const CLICK = {
  button: 0,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  defaultPrevented: false,
};
const LINK = { href: "/flows/workflows", target: null, download: false };
const HERE = {
  origin: "http://localhost:3400",
  pathname: "/agents/orchestrators/support",
  search: "?tab=model",
};

describe("guardedNavigation", () => {
  it("guards a plain in-app link", () => {
    expect(guardedNavigation(CLICK, LINK, HERE)).toBe("/flows/workflows");
  });
  it("keeps query and hash of the target", () => {
    expect(
      guardedNavigation(CLICK, { ...LINK, href: "/system/llm?x=1#keys" }, HERE),
    ).toBe("/system/llm?x=1#keys");
  });
  it("lets new-tab clicks, downloads and other targets through", () => {
    expect(
      guardedNavigation({ ...CLICK, metaKey: true }, LINK, HERE),
    ).toBeNull();
    expect(guardedNavigation({ ...CLICK, button: 1 }, LINK, HERE)).toBeNull();
    expect(
      guardedNavigation(CLICK, { ...LINK, download: true }, HERE),
    ).toBeNull();
    expect(
      guardedNavigation(CLICK, { ...LINK, target: "_blank" }, HERE),
    ).toBeNull();
  });
  it("lets other origins and handled clicks through", () => {
    expect(
      guardedNavigation(CLICK, { ...LINK, href: "https://idaria.ai/" }, HERE),
    ).toBeNull();
    expect(
      guardedNavigation({ ...CLICK, defaultPrevented: true }, LINK, HERE),
    ).toBeNull();
  });
  it("does not guard a jump within the same view", () => {
    expect(
      guardedNavigation(
        CLICK,
        { ...LINK, href: "/agents/orchestrators/support?tab=model#top" },
        HERE,
      ),
    ).toBeNull();
  });
});
