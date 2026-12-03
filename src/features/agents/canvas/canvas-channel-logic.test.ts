import { describe, expect, it } from "vitest";

import type { OperatorAgentDto } from "@/lib/core/agents";

import {
  channelAccess,
  firstOffered,
  meaningsFor,
  reachesNobody,
  withChannel,
} from "./canvas-channel-logic";

function agent(patch: Partial<OperatorAgentDto> = {}): OperatorAgentDto {
  return {
    id: "id-mira",
    slug: "mira",
    name: "Mira",
    description: null,
    privacy_profile: "default",
    status: "enabled",
    created_at: "",
    updated_at: "",
    active: true,
    memory_scope: [],
    plugins: [],
    bindings: [],
    ...patch,
  } as OperatorAgentDto;
}

describe("channel dialog logic", () => {
  it("tells whether the channel is in the availability", () => {
    expect(channelAccess(agent(), "teams")).toBe("unknown");
    expect(
      channelAccess(
        agent({
          availability: { everyone: true, channels: null, principals: [] },
        }),
        "teams",
      ),
    ).toBe("all");
    const listed = agent({
      availability: { everyone: true, channels: ["teams"], principals: [] },
    });
    expect(channelAccess(listed, "teams")).toBe("listed");
    expect(channelAccess(listed, "slack")).toBe("missing");
  });

  it("adds a channel without touching anything else", () => {
    const base = {
      everyone: false,
      channels: ["teams"],
      principals: ["role:hr"],
    };
    expect(withChannel(base, "slack")).toEqual({
      ...base,
      channels: ["teams", "slack"],
    });
    expect(withChannel(base, "teams")).toBeNull();
    expect(withChannel({ ...base, channels: null }, "slack")).toBeNull();
  });

  it("offers no routing to a facilitator", () => {
    const facilitator = agent({
      archetype: "facilitator" as never,
      availability: { everyone: true, channels: ["teams"], principals: [] },
    });
    const meanings = meaningsFor(facilitator, "slack");
    expect(meanings.access.offered).toBe(true);
    expect(meanings.conversation).toEqual({
      offered: false,
      reason: "facilitator",
    });
    expect(firstOffered(meanings)).toBe("access");
  });

  it("starts with a conversation when the channel is already allowed", () => {
    const meanings = meaningsFor(
      agent({
        availability: { everyone: true, channels: null, principals: [] },
      }),
      "teams",
    );
    expect(meanings.access).toEqual({ offered: false, reason: "access_all" });
    expect(firstOffered(meanings)).toBe("conversation");
  });

  it("knows an agent nobody may use", () => {
    expect(
      reachesNobody(
        agent({
          availability: { everyone: false, channels: null, principals: [] },
        }),
      ),
    ).toBe(true);
    expect(reachesNobody(agent())).toBe(false);
  });
});
