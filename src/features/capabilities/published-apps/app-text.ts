import type { PublishedAppDto } from "@/lib/core/admin-publish";

export type LiveState =
  | { kind: "not_live" }
  | { kind: "latest"; version: number }
  | { kind: "older"; version: number; latest: number };

/** Which version of an app is live, and whether a newer one waits. */
export function liveState(app: PublishedAppDto): LiveState {
  if (app.current_version === null) return { kind: "not_live" };
  if (app.current_version === app.latest_version)
    return { kind: "latest", version: app.current_version };
  return {
    kind: "older",
    version: app.current_version,
    latest: app.latest_version,
  };
}

/** The first characters of a content hash, enough to compare versions. */
export function shortHash(hash: string): string {
  return hash.slice(0, 12);
}
