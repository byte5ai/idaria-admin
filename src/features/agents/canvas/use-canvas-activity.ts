"use client";

import { useEffect, useState } from "react";

import { callJson, getExecutionOverview } from "@/lib/core/agents";

import {
  activitiesOf,
  type CanvasActivity,
  type RunningRoutine,
} from "./canvas-activity";

const POLL_MS = 5000;

async function listRunningRoutines(): Promise<RunningRoutine[]> {
  const { routines } = await callJson<{
    routines?: Array<{
      id?: unknown;
      running?: unknown;
      agentSlug?: unknown;
      channel?: unknown;
    }>;
  }>("/v1/routines");
  return (routines ?? []).flatMap((routine) =>
    typeof routine.id === "string" && routine.running === true
      ? [
          {
            id: routine.id,
            agentSlug:
              typeof routine.agentSlug === "string" ? routine.agentSlug : null,
            channel:
              typeof routine.channel === "string" ? routine.channel : null,
          },
        ]
      : [],
  );
}

/**
 * What runs now, asked again every few seconds while the page is visible.
 * Quiet on purpose: a failed read shows nothing running and says so through
 * `available`, it never raises the page's loading or error state.
 */
export function useCanvasActivity(): {
  activities: CanvasActivity[];
  /** `false` = the instance did not answer; nothing is known. */
  available: boolean;
} {
  const [state, setState] = useState<{
    activities: CanvasActivity[];
    available: boolean;
  }>({ activities: [], available: true });

  useEffect(() => {
    let alive = true;
    const read = async () => {
      if (document.visibilityState !== "visible") return;
      const [execution, routines] = await Promise.all([
        getExecutionOverview().catch(() => undefined),
        listRunningRoutines().catch(() => undefined),
      ]);
      if (!alive) return;
      setState({
        activities: activitiesOf(execution, routines ?? []),
        available: execution !== undefined || routines !== undefined,
      });
    };
    void read();
    const timer = window.setInterval(() => void read(), POLL_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  return state;
}
