import type { PluginGrantsView } from "@/lib/core/api";

/**
 * ADR-0420 — the operator's answer to `permissions.direct_messages`: which
 * agents may write to whom, how often and when. The kernel validates the
 * same bounds (`channels/operatorDirectSend/policy.ts`); this module keeps
 * the editor inside them so a save is not refused for a typo.
 */

export const DAILY_LIMIT_PER_RECIPIENT_MAX = 5;
export const DAILY_LIMIT_TOTAL_MAX = 2000;
export const RATE_PER_MINUTE_DEFAULT = 30;
export const RATE_PER_MINUTE_MAX = 120;
export const MAX_LISTED_RECIPIENTS = 1000;
export const MAX_GRANTED_AGENTS = 20;

/** 1 = Monday … 7 = Sunday, as the kernel counts. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7];

export type DeliveryWindow = {
  timezone: string;
  weekdays: Weekday[];
  /** local wall time, `HH:MM`. */
  from: string;
  until: string;
};

/** The policy as the grants view shows it (snake_case). */
export type DirectMessagePolicyView = {
  channel_types: string[];
  agents: string[];
  recipients: { mode: "list"; person_ids: string[] } | { mode: "directory" };
  daily_limit_per_recipient: number;
  daily_limit_total: number | null;
  rate_per_minute: number;
  window: DeliveryWindow;
};

export type DirectMessagesGrantView = {
  /** `permissions.direct_messages` of the installed manifest. */
  declared: { channels: string[]; reason: string } | null;
  /** The policy on record; `null` = nothing granted. */
  granted: DirectMessagePolicyView | null;
  granted_by: string | null;
  granted_at: string | null;
  /** A row the kernel cannot read: nothing is in effect. */
  unreadable: boolean;
};

/** The grants view of a kernel that knows direct messages. */
export type GrantsViewWithDirectMessages = PluginGrantsView & {
  direct_messages?: DirectMessagesGrantView;
};

/** What the editor holds. */
export type PolicyDraft = {
  /** `false` = no grant (a save revokes one on record). */
  enabled: boolean;
  channelTypes: string[];
  agents: string[];
  mode: "list" | "directory";
  personIds: string[];
  dailyLimitPerRecipient: number;
  /** `null` = none; required for `directory`. */
  dailyLimitTotal: number | null;
  ratePerMinute: number;
  window: DeliveryWindow;
};

/** `direct_messages` of a `PUT …/grants`: `null` revokes. */
export type PolicyPayload = {
  channel_types: string[];
  agents: string[];
  recipients: { mode: "list"; person_ids: string[] } | { mode: "directory" };
  daily_limit_per_recipient: number;
  daily_limit_total?: number;
  rate_per_minute: number;
  window: DeliveryWindow;
} | null;

/** Monday–Friday 09:00–17:00, as the kernel grants without a window. */
export function defaultWindow(timezone: string): DeliveryWindow {
  return { timezone, weekdays: [1, 2, 3, 4, 5], from: "09:00", until: "17:00" };
}

export function directMessagesOf(
  view: PluginGrantsView,
): DirectMessagesGrantView | null {
  return (view as GrantsViewWithDirectMessages).direct_messages ?? null;
}

/** `true` when the plugin asks for direct messages or a grant is on record. */
export function showsDirectMessages(view: PluginGrantsView): boolean {
  const dm = directMessagesOf(view);
  return dm !== null && (dm.declared !== null || dm.granted !== null);
}

/** The editor's start: the policy on record, or a closed default. */
export function draftOf(
  dm: DirectMessagesGrantView,
  timezone: string,
): PolicyDraft {
  const granted = dm.granted;
  if (!granted) {
    return {
      enabled: false,
      channelTypes: [],
      agents: [],
      mode: "list",
      personIds: [],
      dailyLimitPerRecipient: 1,
      dailyLimitTotal: null,
      ratePerMinute: RATE_PER_MINUTE_DEFAULT,
      window: defaultWindow(timezone),
    };
  }
  return {
    enabled: true,
    channelTypes: [...granted.channel_types],
    agents: [...granted.agents],
    mode: granted.recipients.mode,
    personIds:
      granted.recipients.mode === "list"
        ? [...granted.recipients.person_ids]
        : [],
    dailyLimitPerRecipient: granted.daily_limit_per_recipient,
    dailyLimitTotal: granted.daily_limit_total,
    ratePerMinute: granted.rate_per_minute,
    window: { ...granted.window, weekdays: [...granted.window.weekdays] },
  };
}

export function payloadOf(draft: PolicyDraft): PolicyPayload {
  if (!draft.enabled) return null;
  return {
    channel_types: [...draft.channelTypes],
    agents: [...draft.agents],
    recipients:
      draft.mode === "directory"
        ? { mode: "directory" }
        : { mode: "list", person_ids: [...draft.personIds] },
    daily_limit_per_recipient: draft.dailyLimitPerRecipient,
    ...(draft.dailyLimitTotal !== null
      ? { daily_limit_total: draft.dailyLimitTotal }
      : {}),
    rate_per_minute: draft.ratePerMinute,
    window: {
      ...draft.window,
      weekdays: [...draft.window.weekdays].sort((a, b) => a - b),
    },
  };
}

/** The payload of what is on record, to tell a change from none. */
function storedPayload(dm: DirectMessagesGrantView): PolicyPayload {
  return dm.granted ? payloadOf(draftOf(dm, dm.granted.window.timezone)) : null;
}

/**
 * `true` when saving would change the grant. An unreadable grant counts as
 * changed once the operator touched the editor: saving writes a readable one.
 */
export function policyChanged(
  dm: DirectMessagesGrantView,
  draft: PolicyDraft,
): boolean {
  return JSON.stringify(storedPayload(dm)) !== JSON.stringify(payloadOf(draft));
}

export type PolicyProblem =
  | "total_required"
  | "total_range"
  | "per_recipient_range"
  | "rate_range"
  | "weekdays_empty"
  | "window_order"
  | "window_format"
  | "too_many_recipients"
  | "too_many_agents";

const WALL_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function inRange(value: number, max: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= max;
}

/** What the kernel would refuse, in the order the editor shows it. */
export function policyProblems(draft: PolicyDraft): PolicyProblem[] {
  if (!draft.enabled) return [];
  const problems: PolicyProblem[] = [];
  if (draft.mode === "directory" && draft.dailyLimitTotal === null) {
    problems.push("total_required");
  }
  if (
    draft.dailyLimitTotal !== null &&
    !inRange(draft.dailyLimitTotal, DAILY_LIMIT_TOTAL_MAX)
  ) {
    problems.push("total_range");
  }
  if (!inRange(draft.dailyLimitPerRecipient, DAILY_LIMIT_PER_RECIPIENT_MAX)) {
    problems.push("per_recipient_range");
  }
  if (!inRange(draft.ratePerMinute, RATE_PER_MINUTE_MAX)) {
    problems.push("rate_range");
  }
  if (draft.window.weekdays.length === 0) problems.push("weekdays_empty");
  if (
    !WALL_TIME.test(draft.window.from) ||
    !WALL_TIME.test(draft.window.until)
  ) {
    problems.push("window_format");
  } else if (draft.window.until <= draft.window.from) {
    problems.push("window_order");
  }
  if (draft.mode === "list" && draft.personIds.length > MAX_LISTED_RECIPIENTS) {
    problems.push("too_many_recipients");
  }
  if (draft.agents.length > MAX_GRANTED_AGENTS)
    problems.push("too_many_agents");
  return problems;
}

/**
 * `true` when the save widens the reach to the whole directory: the one
 * change the operator confirms with the effect spelled out (ADR-0420 names
 * it in the audit row as well).
 */
export function widensToDirectory(
  dm: DirectMessagesGrantView,
  draft: PolicyDraft,
): boolean {
  return (
    draft.enabled &&
    draft.mode === "directory" &&
    dm.granted?.recipients.mode !== "directory"
  );
}

/** Why a granted policy reaches nobody yet; empty when it reaches someone. */
export function reachGaps(
  draft: PolicyDraft,
): ("no_channel" | "no_agent" | "no_recipient")[] {
  if (!draft.enabled) return [];
  return [
    ...(draft.channelTypes.length === 0 ? (["no_channel"] as const) : []),
    ...(draft.agents.length === 0 ? (["no_agent"] as const) : []),
    ...(draft.mode === "list" && draft.personIds.length === 0
      ? (["no_recipient"] as const)
      : []),
  ];
}

/** `toggled` for weekdays, kept in calendar order. */
export function toggledWeekday(
  days: readonly Weekday[],
  day: Weekday,
  on: boolean,
): Weekday[] {
  const rest = days.filter((entry) => entry !== day);
  return (on ? [...rest, day] : rest).sort((a, b) => a - b);
}
