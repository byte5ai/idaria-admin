import { describe, expect, it } from "vitest";

import type { PluginGrantsView } from "@/lib/core/api";

import {
  defaultWindow,
  type DirectMessagePolicyView,
  type DirectMessagesGrantView,
  draftOf,
  payloadOf,
  policyChanged,
  policyProblems,
  reachGaps,
  showsDirectMessages,
  toggledWeekday,
  widensToDirectory,
} from "./direct-messages-policy";
import { grantsPayload, grantsSelectionOf } from "./grants-selection";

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
    const draft = draftOf(asked, ZONE);
    expect(draft.enabled).toBe(false);
    expect(draft.agents).toEqual([]);
    expect(draft.personIds).toEqual([]);
    expect(draft.dailyLimitPerRecipient).toBe(1);
    expect(draft.window).toEqual(defaultWindow(ZONE));
    expect(payloadOf(draft)).toBeNull();
  });

  it("starts from the policy on record", () => {
    expect(payloadOf(draftOf(granted, ZONE))).toEqual({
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
    expect(policyChanged(granted, draftOf(granted, ZONE))).toBe(false);
    expect(policyChanged(asked, draftOf(asked, ZONE))).toBe(false);
  });

  it("is changed by switching off a grant (a revoke)", () => {
    expect(
      policyChanged(granted, { ...draftOf(granted, ZONE), enabled: false }),
    ).toBe(true);
  });

  it("is changed by a person added to the list", () => {
    const draft = draftOf(granted, ZONE);
    expect(
      policyChanged(granted, {
        ...draft,
        personIds: [...draft.personIds, "p-2"],
      }),
    ).toBe(true);
  });
});

describe("policyProblems", () => {
  const open = { ...draftOf(asked, ZONE), enabled: true };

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
    expect(
      policyProblems({
        ...open,
        window: { ...open.window, weekdays: [], from: "17:00", until: "09:00" },
      }),
    ).toEqual(["weekdays_empty", "window_order"]);
    expect(
      policyProblems({ ...open, window: { ...open.window, from: "9" } }),
    ).toEqual(["window_format"]);
  });

  it("asks nothing of a switched-off policy", () => {
    expect(
      policyProblems({ ...open, enabled: false, mode: "directory" }),
    ).toEqual([]);
  });
});

describe("widensToDirectory", () => {
  it("is true only when the whole directory is newly granted", () => {
    const draft = { ...draftOf(granted, ZONE), mode: "directory" as const };
    expect(widensToDirectory(granted, draft)).toBe(true);
    expect(widensToDirectory(asked, { ...draft, enabled: true })).toBe(true);
    expect(
      widensToDirectory(
        {
          ...granted,
          granted: { ...policy, recipients: { mode: "directory" } },
        },
        draft,
      ),
    ).toBe(false);
    expect(widensToDirectory(granted, draftOf(granted, ZONE))).toBe(false);
  });
});

describe("reachGaps", () => {
  it("names why a fresh grant reaches nobody", () => {
    expect(reachGaps({ ...draftOf(asked, ZONE), enabled: true })).toEqual([
      "no_channel",
      "no_agent",
      "no_recipient",
    ]);
    expect(reachGaps(draftOf(granted, ZONE))).toEqual([]);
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
    expect(grantsPayload(view, grantsSelectionOf(view, ZONE))).toEqual({});
  });

  it("sends the complete policy once it changed", () => {
    const view = grantsView(asked);
    const selection = grantsSelectionOf(view, ZONE);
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
    const selection = grantsSelectionOf(view, ZONE);
    expect(
      grantsPayload(view, {
        ...selection,
        directMessages: { ...selection.directMessages!, enabled: false },
      }),
    ).toEqual({ direct_messages: null });
  });
});
