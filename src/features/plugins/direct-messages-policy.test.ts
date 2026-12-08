import { describe, expect, it } from "vitest";

import type { PluginGrantsView } from "@/lib/core/api";

import {
  channelChoices,
  defaultWindow,
  type DirectMessagePolicyView,
  type DirectMessagesGrantView,
  draftOf,
  INSTANCE_ZONE,
  payloadOf,
  policyChanged,
  policyProblems,
  reachConfirmation,
  reachGaps,
  showsDirectMessages,
  toggledWeekday,
} from "./direct-messages-policy";
import { grantsPayload, grantsSelectionOf, saveGate } from "./grants-selection";

const ZONE = "Europe/Berlin";

const policy: DirectMessagePolicyView = {
  channel_types: ["teams"],
  agents: ["belegbert"],
  recipients: { mode: "list", person_ids: ["p-1"] },
  daily_limit_per_recipient: 1,
  daily_limit_total: null,
  rate_per_minute: 30,
  window: defaultWindow(ZONE),
};

const asked: DirectMessagesGrantView = {
  declared: { channels: ["teams"], reason: "Belege nachfordern" },
  granted: null,
  granted_by: null,
  granted_at: null,
  unreadable: false,
};

const granted: DirectMessagesGrantView = {
  ...asked,
  granted: policy,
  granted_by: "admin",
  granted_at: "2026-12-08T09:00:00Z",
};

const grantsView = (dm?: DirectMessagesGrantView): PluginGrantsView =>
  ({
    id: "p",
    declared: { sql: null, public_paths: [], optional_requires: [] },
    granted: { sql: false, sql_ledger: null, public_paths: [] },
    state: "active",
    missing: [],
    orphaned_public_paths: [],
    last_activation_error: null,
    last_activation_error_at: null,
    ...(dm ? { direct_messages: dm } : {}),
  }) as PluginGrantsView;

describe("draftOf", () => {
  it("starts closed when nothing is granted: nobody, one a day, Mon–Fri", () => {
    const draft = draftOf(asked);
    expect(draft.enabled).toBe(false);
    expect(draft.agents).toEqual([]);
    expect(draft.personIds).toEqual([]);
    expect(draft.dailyLimitPerRecipient).toBe(1);
    expect(draft.window).toEqual(defaultWindow(INSTANCE_ZONE));
    expect(payloadOf(draft)).toBeNull();
  });

  it("leaves the window to the kernel until a zone is picked", () => {
    const draft = { ...draftOf(asked), enabled: true };
    expect(payloadOf(draft)).not.toHaveProperty("window");
    expect(
      payloadOf({ ...draft, window: { ...draft.window, timezone: ZONE } }),
    ).toMatchObject({ window: defaultWindow(ZONE) });
  });

  it("starts from the policy on record", () => {
    expect(payloadOf(draftOf(granted))).toEqual({
      channel_types: ["teams"],
      agents: ["belegbert"],
      recipients: { mode: "list", person_ids: ["p-1"] },
      daily_limit_per_recipient: 1,
      rate_per_minute: 30,
      window: defaultWindow(ZONE),
    });
  });
});

describe("policyChanged", () => {
  it("is unchanged for the loaded policy and for an untouched ask", () => {
    expect(policyChanged(granted, draftOf(granted))).toBe(false);
    expect(policyChanged(asked, draftOf(asked))).toBe(false);
  });

  it("is changed by switching off a grant (a revoke)", () => {
    expect(
      policyChanged(granted, { ...draftOf(granted), enabled: false }),
    ).toBe(true);
  });

  it("is changed by a person added to the list", () => {
    const draft = draftOf(granted);
    expect(
      policyChanged(granted, {
        ...draft,
        personIds: [...draft.personIds, "p-2"],
      }),
    ).toBe(true);
  });
});

describe("policyProblems", () => {
  const open = { ...draftOf(asked), enabled: true };

  it("requires a total for the whole directory", () => {
    expect(policyProblems({ ...open, mode: "directory" })).toEqual([
      "total_required",
    ]);
    expect(
      policyProblems({ ...open, mode: "directory", dailyLimitTotal: 40 }),
    ).toEqual([]);
  });

  it("keeps the limits inside the kernel's bounds", () => {
    expect(
      policyProblems({
        ...open,
        dailyLimitTotal: 2001,
        dailyLimitPerRecipient: 6,
        ratePerMinute: 0,
      }),
    ).toEqual(["total_range", "per_recipient_range", "rate_range"]);
  });

  it("checks the window", () => {
    const zoned = { ...open.window, timezone: ZONE };
    expect(
      policyProblems({
        ...open,
        window: { ...zoned, weekdays: [], from: "17:00", until: "09:00" },
      }),
    ).toEqual(["weekdays_empty", "window_order"]);
    expect(
      policyProblems({ ...open, window: { ...zoned, from: "9" } }),
    ).toEqual(["window_format"]);
  });

  it("needs a zone once the window differs from the kernel's default", () => {
    const hours = { ...open.window, from: "08:00" };
    expect(policyProblems({ ...open, window: hours })).toEqual([
      "window_zone_required",
    ]);
    expect(
      policyProblems({ ...open, window: { ...hours, timezone: ZONE } }),
    ).toEqual([]);
  });

  it("asks nothing of a switched-off policy", () => {
    expect(
      policyProblems({ ...open, enabled: false, mode: "directory" }),
    ).toEqual([]);
  });
});

describe("reachConfirmation", () => {
  const onDirectory: DirectMessagesGrantView = {
    ...granted,
    granted: {
      ...policy,
      recipients: { mode: "directory" },
      daily_limit_total: 40,
    },
  };

  it("asks when the whole directory is newly granted", () => {
    const draft = {
      ...draftOf(granted),
      mode: "directory" as const,
      dailyLimitTotal: 40,
    };
    expect(reachConfirmation(granted, draft)).toEqual({ kind: "directory" });
    expect(reachConfirmation(asked, { ...draft, enabled: true })).toEqual({
      kind: "directory",
    });
  });

  it("asks nothing for an unchanged or narrowed directory grant", () => {
    const draft = draftOf(onDirectory);
    expect(reachConfirmation(onDirectory, draft)).toBeNull();
    expect(
      reachConfirmation(onDirectory, { ...draft, dailyLimitTotal: 20 }),
    ).toBeNull();
    expect(reachConfirmation(onDirectory, { ...draft, agents: [] })).toBeNull();
    expect(reachConfirmation(granted, draftOf(granted))).toBeNull();
  });

  it("asks when a directory grant gets more agents, channels or limits", () => {
    const draft = draftOf(onDirectory);
    expect(
      reachConfirmation(
        {
          ...onDirectory,
          declared: { channels: ["teams", "slack"], reason: "" },
        },
        {
          ...draft,
          agents: [...draft.agents, "kassenkarl"],
          channelTypes: ["teams", "slack"],
          dailyLimitTotal: 80,
          dailyLimitPerRecipient: 2,
        },
      ),
    ).toEqual({
      kind: "widened",
      addedAgents: ["kassenkarl"],
      addedChannels: ["slack"],
      total: { from: 40, to: 80 },
      perRecipient: { from: 1, to: 2 },
    });
  });
});

describe("channelChoices", () => {
  it("lists the declared channels, then granted ones no longer declared", () => {
    const stale: DirectMessagesGrantView = {
      ...granted,
      granted: { ...policy, channel_types: ["teams", "slack"] },
    };
    const draft = draftOf(stale);
    expect(channelChoices(stale, draft)).toEqual([
      { type: "teams", declared: true },
      { type: "slack", declared: false },
    ]);
    // Unticked, it stays in view until saved; the save is blocked while ticked.
    expect(policyProblems(draft, ["teams"])).toEqual(["channel_not_declared"]);
    const unticked = { ...draft, channelTypes: ["teams"] };
    expect(channelChoices(stale, unticked)).toHaveLength(2);
    expect(policyProblems(unticked, ["teams"])).toEqual([]);
  });
});

describe("reachGaps", () => {
  it("names why a fresh grant reaches nobody", () => {
    expect(reachGaps({ ...draftOf(asked), enabled: true })).toEqual([
      "no_channel",
      "no_agent",
      "no_recipient",
    ]);
    expect(reachGaps(draftOf(granted))).toEqual([]);
  });
});

describe("toggledWeekday", () => {
  it("keeps the days in calendar order", () => {
    expect(toggledWeekday([1, 3], 2, true)).toEqual([1, 2, 3]);
    expect(toggledWeekday([1, 2, 3], 2, false)).toEqual([1, 3]);
  });
});

describe("grants payload with direct messages", () => {
  it("shows the editor only for a kernel that reports the grant", () => {
    expect(showsDirectMessages(grantsView())).toBe(false);
    expect(showsDirectMessages(grantsView(asked))).toBe(true);
  });

  it("sends nothing while the policy is unchanged", () => {
    const view = grantsView(granted);
    expect(grantsPayload(view, grantsSelectionOf(view))).toEqual({});
  });

  it("sends the complete policy once it changed", () => {
    const view = grantsView(asked);
    const selection = grantsSelectionOf(view);
    const payload = grantsPayload(view, {
      ...selection,
      directMessages: {
        ...selection.directMessages!,
        enabled: true,
        channelTypes: ["teams"],
      },
    });
    expect(payload.direct_messages).toMatchObject({
      channel_types: ["teams"],
      agents: [],
      recipients: { mode: "list", person_ids: [] },
    });
  });

  it("sends null to revoke", () => {
    const view = grantsView(granted);
    const selection = grantsSelectionOf(view);
    expect(
      grantsPayload(view, {
        ...selection,
        directMessages: { ...selection.directMessages!, enabled: false },
      }),
    ).toEqual({ direct_messages: null });
  });
});

describe("saveGate", () => {
  const view = grantsView(granted);
  const loaded = grantsSelectionOf(view);
  const withDraft = (
    patch: Partial<NonNullable<typeof loaded.directMessages>>,
  ) => ({
    ...loaded,
    directMessages: { ...loaded.directMessages!, ...patch },
  });

  it("blocks the button while nothing changed", () => {
    expect(saveGate(view, loaded)).toEqual({
      kind: "blocked",
      reason: "unchanged",
    });
  });

  it("blocks the button for a policy the kernel would refuse", () => {
    expect(
      saveGate(view, withDraft({ mode: "directory", dailyLimitTotal: null })),
    ).toEqual({ kind: "blocked", reason: "policy_invalid" });
  });

  it("blocks the button on a view whose revision is unreadable", () => {
    const stale = { ...view, revision: null } as PluginGrantsView;
    expect(saveGate(stale, withDraft({ personIds: ["p-1", "p-2"] }))).toEqual({
      kind: "blocked",
      reason: "revision_unreadable",
    });
  });

  it("saves a list change at once", () => {
    expect(saveGate(view, withDraft({ personIds: ["p-1", "p-2"] }))).toEqual({
      kind: "save",
    });
  });

  it("asks before the whole directory is granted", () => {
    expect(
      saveGate(view, withDraft({ mode: "directory", dailyLimitTotal: 40 })),
    ).toEqual({ kind: "confirm", reach: { kind: "directory" } });
  });

  it("asks before a directory grant is widened, not before it narrows", () => {
    const onDirectory = grantsView({
      ...granted,
      granted: {
        ...policy,
        recipients: { mode: "directory" },
        daily_limit_total: 40,
      },
    });
    const start = grantsSelectionOf(onDirectory);
    const patch = (p: Partial<NonNullable<typeof start.directMessages>>) => ({
      ...start,
      directMessages: { ...start.directMessages!, ...p },
    });
    expect(saveGate(onDirectory, patch({ dailyLimitTotal: 80 }))).toMatchObject(
      { kind: "confirm", reach: { kind: "widened" } },
    );
    expect(saveGate(onDirectory, patch({ dailyLimitTotal: 20 }))).toEqual({
      kind: "save",
    });
    expect(saveGate(onDirectory, patch({ enabled: false }))).toEqual({
      kind: "save",
    });
  });
});
