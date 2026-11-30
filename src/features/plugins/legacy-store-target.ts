import { decodePluginIdSegment } from "@/lib/core/plugin-id";

import { pluginHref } from "./plugins-api";

/**
 * Where a link of the core's `/store/<id>` goes. The id is decoded and encoded
 * again, so a scoped id (`@idaria/x`) stays one segment however the framework
 * handed it over. `null` for a segment that is no plugin id.
 */
export function legacyStoreTarget(
  segment: string,
  query: { connected?: string; reason?: string },
): string | null {
  const id = decodePluginIdSegment(segment);
  if (!id) return null;
  const search = new URLSearchParams({
    ...(query.connected ? { connected: query.connected } : {}),
    ...(query.reason ? { reason: query.reason } : {}),
  }).toString();
  return `${pluginHref(id)}${search ? `?${search}` : ""}`;
}
