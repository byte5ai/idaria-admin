import { describe, expect, it } from "vitest";

import type { AgentReachDto } from "@/lib/core/agents";

import { reachLineOf } from "./agent-reach-lines";

const base: AgentReachDto = {
  systems: [
    {
      key: "plugin:@idaria/odoo",
      type: "plugin",
      ref: "@idaria/odoo",
      name: "Odoo",
      read: true,
      write: true,
      declared: true,
      via: ["grant"],
    },
  ],
  connected_systems: 3,
  covers_every_system: false,
  broad: false,
};

describe("#2423 reachLineOf", () => {
  it("reads an older middleware as before", () => {
    expect(reachLineOf(base)).toEqual({
      kind: "systems",
      count: 1,
      total: 3,
      reads: 1,
      writes: 1,
      broad: false,
      capabilities: [],
    });
    expect(reachLineOf(null)).toEqual({ kind: "unavailable" });
  });

  it("names granted kernel capabilities next to the systems", () => {
    const line = reachLineOf({
      ...base,
      instance_default: false,
      kernel_capabilities: [
        { id: "kernel:sandbox", name: "Code sandbox", tools: ["execute"] },
      ],
    });
    expect(line.kind === "systems" && line.capabilities).toEqual([
      "Code sandbox",
    ]);
  });

  it("says base modules only for the instance default and names what does not take effect", () => {
    expect(
      reachLineOf({
        ...base,
        systems: [],
        instance_default: true,
        inactive_grants: [
          {
            key: "plugin:@idaria/odoo",
            type: "plugin",
            ref: "@idaria/odoo",
            name: "Odoo",
          },
          {
            key: "mcp:s1/search",
            type: "mcp_tool",
            ref: "s1",
            name: "jira",
            tool: "search",
          },
        ],
      }),
    ).toEqual({ kind: "base_only", inactive: ["Odoo", "jira/search"] });
  });
});
