import { describe, expect, it } from "vitest";

import type { Plugin } from "@/lib/core/store-types";

import { splitChannelPlugins } from "./channel-plugins";

const plugin = (
  name: string,
  kind: Plugin["kind"],
  install_state: Plugin["install_state"],
) => ({ id: name, name, kind, install_state }) as Plugin;

describe("splitChannelPlugins", () => {
  it("keeps channels only and counts a pending update as installed", () => {
    const { installed, available } = splitChannelPlugins([
      plugin("Telegram", "channel", "update-available"),
      plugin("Odoo", "tool", "installed"),
      plugin("Slack", "channel", "available"),
      plugin("Discord", "channel", "installed"),
      plugin("Matrix", "channel", "incompatible"),
    ]);
    expect(installed.map((entry) => entry.name)).toEqual([
      "Discord",
      "Telegram",
    ]);
    expect(available.map((entry) => entry.name)).toEqual(["Matrix", "Slack"]);
  });
});
