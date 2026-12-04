import { describe, expect, it } from "vitest";

import type { OperatorAgentDto } from "@/lib/core/agents";
import { ApiError } from "@/lib/core/api";

import {
  leadOf,
  parseTeamErrorCode,
  teamAsking,
  teamRefusal,
  type TeamRelation,
} from "./canvas-team-api";

const agent = (slug: string, patch: Record<string, unknown> = {}) =>
  ({ slug, name: slug, ...patch }) as unknown as OperatorAgentDto;

const TEAMS: TeamRelation[] = [
  { lead: "top", member: "mid" },
  { lead: "mid", member: "leaf" },
];

describe("leadOf", () => {
  it("names the lead of a member, and none for a root", () => {
    expect(leadOf("leaf", TEAMS)).toBe("mid");
    expect(leadOf("top", TEAMS)).toBeNull();
  });
});

describe("teamRefusal", () => {
  it("lets an agent without a team join one", () => {
    expect(teamRefusal(agent("top"), agent("new"), TEAMS)).toBeNull();
    expect(teamRefusal(agent("leaf"), agent("new"), TEAMS)).toBeNull();
  });

  it("lets a member move to another lead", () => {
    expect(teamRefusal(agent("top"), agent("leaf"), TEAMS)).toBeNull();
  });

  it("refuses an agent in its own team and a pair that already is one", () => {
    expect(teamRefusal(agent("top"), agent("top"), TEAMS)).toBe("self");
    expect(teamRefusal(agent("top"), agent("mid"), TEAMS)).toBe("same");
  });

  it("refuses a circle, also over several levels", () => {
    expect(teamRefusal(agent("mid"), agent("top"), TEAMS)).toBe("cycle");
    expect(teamRefusal(agent("leaf"), agent("top"), TEAMS)).toBe("cycle");
  });

  it("refuses a facilitator on either end", () => {
    const facilitator = agent("round", { archetype: "facilitator" });
    expect(teamRefusal(facilitator, agent("new"), TEAMS)).toBe("facilitator");
    expect(teamRefusal(agent("top"), facilitator, TEAMS)).toBe("facilitator");
  });

  it("says nothing while an end is still open", () => {
    expect(teamRefusal(undefined, agent("new"), TEAMS)).toBeNull();
    expect(teamRefusal(agent("top"), undefined, TEAMS)).toBeNull();
  });

  it("does not loop on relations that already form a circle", () => {
    const circle = [
      { lead: "a", member: "b" },
      { lead: "b", member: "a" },
    ];
    expect(teamRefusal(agent("a"), agent("c"), circle)).toBeNull();
  });
});

describe("parseTeamErrorCode", () => {
  const refusal = (error: string) =>
    new ApiError(409, "refused", JSON.stringify({ error }));

  it("names the kernel's refusals", () => {
    expect(parseTeamErrorCode(refusal("team_cycle"))).toBe("team_cycle");
    expect(parseTeamErrorCode(refusal("team_member_has_lead"))).toBe(
      "team_member_has_lead",
    );
    expect(parseTeamErrorCode(refusal("config_revision_conflict"))).toBe(
      "config_revision_conflict",
    );
  });

  it("leaves everything else to the general error text", () => {
    expect(parseTeamErrorCode(refusal("something_new"))).toBeNull();
    expect(parseTeamErrorCode(new ApiError(500, "x", "not json"))).toBeNull();
    expect(parseTeamErrorCode(new Error("offline"))).toBeNull();
  });
});

describe("teamAsking", () => {
  const team = (consultation?: { ready?: boolean; by?: string | null }) => ({
    slug: "top",
    revision: 1,
    lead: null,
    members: [{ slug: "mid", name: "mid", consultation }],
  });

  it("goes by what the kernel reports for the member", () => {
    expect(teamAsking(team({ ready: true, by: "team" }), "mid", false)).toBe(
      "team",
    );
    expect(teamAsking(team({ ready: false, by: "team" }), "mid", false)).toBe(
      "not_ready",
    );
    expect(teamAsking(team({ ready: true, by: null }), "mid", false)).toBe(
      "not_ready",
    );
  });

  it("does not guess while nothing is reported", () => {
    expect(teamAsking(undefined, "mid", false)).toBe("unknown");
    expect(teamAsking(team(), "mid", false)).toBe("unknown");
    expect(teamAsking(team({ ready: true, by: "team" }), "leaf", false)).toBe(
      "unknown",
    );
  });

  it("names the default agent as lead, whatever the kernel reports", () => {
    expect(teamAsking(team({ ready: true, by: "team" }), "mid", true)).toBe(
      "default_lead",
    );
  });
});
