/**
 * Stop asks the kernel to end the running turn (`POST /bot-api/chat/stop`):
 * no further model or tool call runs, and the stream still ends with its
 * `done`, marked `stopped`, carrying the text written so far. Only when the
 * kernel cannot confirm the stop does the browser cut its own connection,
 * which leaves the turn running on the server as before.
 */

type StopStatus = "stopped" | "stopping" | "not_running";

/** How long the stream may take to deliver its `done` after a confirmed stop. */
export const STOPPED_DONE_GRACE_MS = 5_000;

export async function requestTurnStop(
  sessionId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<StopStatus | undefined> {
  return fetchImpl("/bot-api/chat/stop", {
    method: "POST",
    headers: { "content-type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ sessionId }),
  })
    .then(async (res) => {
      if (!res.ok) return undefined;
      const body = (await res.json().catch(() => null)) as {
        status?: unknown;
      } | null;
      const status = body?.status;
      return status === "stopped" ||
        status === "stopping" ||
        status === "not_running"
        ? status
        : undefined;
    })
    .catch(() => undefined);
}

/**
 * Stops the turn of `sessionId` whose stream started at `startedAt`. `abort`
 * cuts the browser's connection of that one stream; it is called at once when
 * the kernel did not confirm the stop, and after `graceMs` otherwise (a no-op
 * once that stream has ended, and it never touches a later turn of the chat).
 */
export async function stopTurn(
  sessionId: string,
  startedAt: number | undefined,
  abort: (sessionId: string, startedAt?: number) => void,
  opts: {
    fetchImpl?: typeof fetch;
    graceMs?: number;
    schedule?: (run: () => void, ms: number) => void;
  } = {},
): Promise<"stopped" | "aborted"> {
  const status = await requestTurnStop(sessionId, opts.fetchImpl);
  if (status !== "stopped") {
    abort(sessionId, startedAt);
    return "aborted";
  }
  const schedule =
    opts.schedule ??
    ((run: () => void, ms: number) => {
      setTimeout(run, ms);
    });
  schedule(
    () => abort(sessionId, startedAt),
    opts.graceMs ?? STOPPED_DONE_GRACE_MS,
  );
  return "stopped";
}
