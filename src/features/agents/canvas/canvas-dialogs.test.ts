import { describe, expect, it } from "vitest";

import type { OperatorAgentDto } from "@/lib/core/agents";
import type { ChannelsListDto } from "@/lib/core/channels";

import {
  bindingInput,
  conversationChoices,
  holdsPlugin,
  linkableAgents,
  OTHER_KEY,
} from "./canvas-dialogs";

const agent = (
  slug: string,
  extra: Partial<OperatorAgentDto> = {},
): OperatorAgentDto =>
  ({
    id: `id-${slug}`,
    slug,
    name: slug,
    status: "enabled",
    plugins: [],
    bindings: [],
    ...extra,
  }) as unknown as OperatorAgentDto;

const channels: ChannelsListDto = {
  channels: [
    {
      channel_type: "teams",
      channel_key: "19:b",
      label: "Vertrieb",
      origin_plugin_id: "teams",
      bound_agent_slug: "sales",
      bound_agent_status: "enabled",
      bound_agent_name: "Sales",
      stale: false,
    },
    {
      channel_type: "teams",
      channel_key: "19:a",
      label: "",
      origin_plugin_id: "teams",
      bound_agent_slug: null,
      bound_agent_status: null,
      bound_agent_name: null,
      stale: false,
    },
    {
      channel_type: "teams",
      channel_key: "19:old",
      label: "Alt",
      origin_plugin_id: "teams",
      bound_agent_slug: null,
      bound_agent_status: null,
      bound_agent_name: null,
      stale: true,
    },
    {
      channel_type: "telegram",
      channel_key: "42",
      label: "Bot",
      origin_plugin_id: "telegram",
      bound_agent_slug: null,
      bound_agent_status: null,
      bound_agent_name: null,
      stale: false,
    },
  ],
  agents: [],
  instance_default_slug: null,
  directory_types: [],
};

describe("conversationChoices", () => {
  it("lists the live conversations of one type, by label", () => {
    expect(conversationChoices(channels, "teams")).toEqual([
      { key: "19:a", label: "19:a", boundSlug: null, boundName: null },
      {
        key: "19:b",
        label: "Vertrieb",
        boundSlug: "sales",
        boundName: "Sales",
      },
    ]);
  });

  it("is empty while the channels are unknown", () => {
    expect(conversationChoices(undefined, "teams")).toEqual([]);
  });
});

describe("linkableAgents", () => {
  it("leaves out the facilitator", () => {
    const list = [agent("a"), agent("f", { archetype: "facilitator" })];
    expect(linkableAgents(list).map((entry) => entry.slug)).toEqual(["a"]);
  });
});

describe("holdsPlugin", () => {
  it("counts only a grant that is switched on", () => {
    const holder = agent("a", {
      plugins: [
        { id: "odoo", enabled: true },
        { id: "jira", enabled: false },
      ],
    } as Partial<OperatorAgentDto>);
    expect(holdsPlugin(holder, "odoo")).toBe(true);
    expect(holdsPlugin(holder, "jira")).toBe(false);
    expect(holdsPlugin(undefined, "odoo")).toBe(false);
  });
});

describe("bindingInput", () => {
  const base = {
    channelType: "teams",
    conversation: "19:a",
    otherKey: "",
    agentSlug: "sales",
  };

  it("takes the chosen conversation", () => {
    expect(bindingInput(base)).toEqual({
      channelType: "teams",
      channelKey: "19:a",
      agentSlug: "sales",
    });
  });

  it("takes a typed key for a conversation the channel has not reported", () => {
    expect(
      bindingInput({ ...base, conversation: OTHER_KEY, otherKey: " 19:new " }),
    ).toMatchObject({ channelKey: "19:new" });
  });

  it("waits until type, key and agent are there", () => {
    expect(bindingInput({ ...base, agentSlug: "" })).toBeNull();
    expect(
      bindingInput({ ...base, conversation: OTHER_KEY, otherKey: " " }),
    ).toBeNull();
    expect(bindingInput({ ...base, channelType: " " })).toBeNull();
  });
});
