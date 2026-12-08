import { ApiError, getConductorWorkflowGraph } from "@/lib/core/api";

import { scheduleZoneMap, type ScheduleZones } from "./cron";
import type { DesignerHandoff } from "./graph";

export type DesignerStart = {
  /** Publish enabled: only a template instantiation asks for it. */
  enable: boolean;
  /** Stored zones of the handoff's slug; `{}` for a new slug, null unknown. */
  zones: ScheduleZones | null;
};

type LoadGraph = (
  slug: string,
) => Promise<{ schedules?: Array<{ cron: string; timezone: string }> }>;

/**
 * A handoff from the chat or a template may name a slug that already exists;
 * its stored zones are read so the zone field shows them instead of UTC.
 */
export async function handoffStart(
  handoff: DesignerHandoff,
  load: LoadGraph = getConductorWorkflowGraph,
): Promise<DesignerStart> {
  const enable = handoff.enable ?? false;
  const slug = handoff.slug?.trim();
  if (!slug) return { enable, zones: {} };
  const zones = await load(slug)
    .then(({ schedules }) => (schedules ? scheduleZoneMap(schedules) : null))
    .catch((error: unknown) =>
      error instanceof ApiError && error.status === 404 ? {} : null,
    );
  return { enable, zones };
}
