import type { AgentAvailability } from "@/lib/core/agent-availability";

/**
 * Permission templates: named presets that fill the existing layers of an
 * agent in one step. A template is a UI convenience only; the kernel knows
 * no permission levels, and every change it makes is an ordinary write of
 * availability or the consultation switches, shown before it is applied.
 */
export const TEMPLATE_IDS = ["basic", "department", "confidential"] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];

/** What a template reads and writes. */
export type PermissionState = {
  availability: AgentAvailability;
  /** Other agents may consult this one. */
  consultable: boolean;
  /** This agent may consult others. */
  mayConsult: boolean;
};

type Target = {
  everyone: boolean;
  /** `true` = every channel (`channels: null`); `false` = keep the list. */
  allChannels: boolean;
  consultable: boolean;
  mayConsult: boolean;
};

/**
 * - basic: everyone, in every channel; asks and may be asked.
 * - department: only the people and roles named for it, in the channels set
 *   for it; asks and may be asked.
 * - confidential: only the people and roles named for it, in its channels;
 *   asks others but cannot be asked, so it discloses nothing to colleagues.
 */
const TARGETS: Record<TemplateId, Target> = {
  basic: {
    everyone: true,
    allChannels: true,
    consultable: true,
    mayConsult: true,
  },
  department: {
    everyone: false,
    allChannels: false,
    consultable: true,
    mayConsult: true,
  },
  confidential: {
    everyone: false,
    allChannels: false,
    consultable: false,
    mayConsult: true,
  },
};

export type TemplateChange =
  | { field: "everyone"; from: boolean; to: boolean }
  | { field: "channels"; from: string[] | null; to: string[] | null }
  | { field: "consultable"; from: boolean; to: boolean }
  | { field: "mayConsult"; from: boolean; to: boolean };

export type TemplatePlan = {
  changes: TemplateChange[];
  /** The state after applying; equal to the current one without changes. */
  next: PermissionState;
  /**
   * After applying, nobody may use the agent: the template names no people,
   * so the ones named for the agent decide, and there are none.
   */
  reachesNobody: boolean;
};

/** What applying `template` to `current` would change, field by field. */
export function planTemplate(
  template: TemplateId,
  current: PermissionState,
): TemplatePlan {
  const target = TARGETS[template];
  const availability: AgentAvailability = {
    ...current.availability,
    everyone: target.everyone,
    channels: target.allChannels ? null : current.availability.channels,
  };
  const next: PermissionState = {
    availability,
    consultable: target.consultable,
    mayConsult: target.mayConsult,
  };
  const changes: TemplateChange[] = [];
  if (current.availability.everyone !== availability.everyone) {
    changes.push({
      field: "everyone",
      from: current.availability.everyone,
      to: availability.everyone,
    });
  }
  if (!sameChannels(current.availability.channels, availability.channels)) {
    changes.push({
      field: "channels",
      from: current.availability.channels,
      to: availability.channels,
    });
  }
  if (current.consultable !== next.consultable) {
    changes.push({
      field: "consultable",
      from: current.consultable,
      to: next.consultable,
    });
  }
  if (current.mayConsult !== next.mayConsult) {
    changes.push({
      field: "mayConsult",
      from: current.mayConsult,
      to: next.mayConsult,
    });
  }
  return {
    changes,
    next,
    reachesNobody:
      !availability.everyone && availability.principals.length === 0,
  };
}

/** Which writes a plan needs: availability and the switches are separate. */
export function writesOf(plan: TemplatePlan): {
  availability: boolean;
  switches: boolean;
} {
  return {
    availability: plan.changes.some(
      (change) => change.field === "everyone" || change.field === "channels",
    ),
    switches: plan.changes.some(
      (change) =>
        change.field === "consultable" || change.field === "mayConsult",
    ),
  };
}

/** The template the current state already matches, if any. */
export function matchingTemplate(current: PermissionState): TemplateId | null {
  return (
    TEMPLATE_IDS.find(
      (template) => planTemplate(template, current).changes.length === 0,
    ) ?? null
  );
}

function sameChannels(a: string[] | null, b: string[] | null): boolean {
  if (a === null || b === null) return a === b;
  return a.length === b.length && [...a].sort().join() === [...b].sort().join();
}
