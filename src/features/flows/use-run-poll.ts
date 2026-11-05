"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  type ConductorRunResult,
  getConductorRun,
  startConductorRun,
} from "@/lib/core/api";

const POLL_MS = 2000;
const MAX_POLLS = 60;

const pause = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

/**
 * Runs a workflow with an empty payload and follows it every 2 s for about
 * two minutes. While it runs, starting another run or editing stays locked.
 */
export function useRunPoll(onDone?: () => void) {
  const [runningSlug, setRunningSlug] = useState<string | null>(null);
  const [result, setResult] = useState<ConductorRunResult | null>(null);
  const [resultSlug, setResultSlug] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(undefined);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const follow = useCallback(async (slug: string, runId: string) => {
    for (let poll = 0; poll < MAX_POLLS; poll += 1) {
      await pause(POLL_MS);
      if (!alive.current) return;
      const latest = await getConductorRun(slug, runId);
      if (!alive.current) return;
      setResult(latest);
      if (latest.run.status !== "running") return;
    }
  }, []);

  const run = useCallback(
    async (slug: string) => {
      setRunningSlug(slug);
      setResultSlug(slug);
      setResult(null);
      setError(undefined);
      await startConductorRun(slug, {})
        .then(async (started) => {
          if (alive.current) setResult(started);
          await follow(slug, started.run.id);
          return started;
        })
        .catch((failure: unknown) => setError(failure));
      if (!alive.current) return;
      setRunningSlug(null);
      onDone?.();
    },
    [follow, onDone],
  );

  /** A parked run was answered: pick it up again and follow it on. */
  const refresh = useCallback(async () => {
    const runId = result?.run.id;
    if (!resultSlug || !runId) return;
    setRunningSlug(resultSlug);
    await getConductorRun(resultSlug, runId)
      .then(async (latest) => {
        if (alive.current) setResult(latest);
        if (latest.run.status === "running") await follow(resultSlug, runId);
        return latest;
      })
      .catch((failure: unknown) => setError(failure));
    if (!alive.current) return;
    setRunningSlug(null);
    onDone?.();
  }, [follow, onDone, result?.run.id, resultSlug]);

  const clear = useCallback(() => {
    setResult(null);
    setResultSlug(null);
    setError(undefined);
  }, []);

  return { run, refresh, runningSlug, result, resultSlug, error, clear };
}
