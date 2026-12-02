import { join, trimEnd } from "lodash";

import { PLUGIN_UI_HOST_THEME } from "./host-theme.generated";

/**
 * The plugin UI stylesheet as this host serves it (core ADR 0367): core's
 * sheet with vocabulary and fallback values, then our host theme, which sets
 * the role variables from design/tokens.json. Plugins keep linking
 * `/bot-api/_harness/plugin-ui.css`; only this host answers it differently.
 */
const CORE_STYLESHEET_PATH = "/api/_harness/plugin-ui.css";

export function composeHostedStylesheet(core: string): string {
  return join([trimEnd(core), PLUGIN_UI_HOST_THEME], "\n\n");
}

export async function serveHostedPluginStylesheet(): Promise<Response> {
  // Resolved per request, like the proxy: one image runs on every platform.
  const base = trimEnd(
    process.env["MIDDLEWARE_URL"] ?? "http://localhost:3979",
    "/",
  );
  const upstream = await fetch(`${base}${CORE_STYLESHEET_PATH}`, {
    cache: "no-store",
  })
    .then((response) => response)
    .catch(() => null);

  if (!upstream?.ok) {
    return new Response(null, { status: upstream?.status ?? 502 });
  }

  const core = await upstream.text();
  return new Response(composeHostedStylesheet(core), {
    headers: {
      "content-type": "text/css; charset=utf-8",
      "cache-control": "public, max-age=300, must-revalidate",
      "x-content-type-options": "nosniff",
    },
  });
}
