import type { NextRequest } from "next/server";

import { PROXY_MAX_BODY_BYTES } from "./proxy-body-limit";
import { PROXY_UPSTREAM_FAILED_CODE } from "./proxy-error-code";
import { publicScheme } from "./public-scheme";

/**
 * Runtime reverse proxy to the middleware — the server half of the
 * same-origin API surface (browser → /bot-api/* → middleware /api/*).
 *
 * /bot-api/* and /p/* used to be next.config.ts rewrites. Next evaluates
 * rewrites() at BUILD time and freezes the destinations into
 * routes-manifest.json, so the published Docker image had the compose
 * hostname (http://middleware:8080) baked in and silently ignored the
 * runtime MIDDLEWARE_URL on every other platform (Fly, Render, bare VMs):
 * every browser call through the proxy failed with ENOTFOUND → 500.
 * These handlers resolve MIDDLEWARE_URL per request instead, so one image
 * runs anywhere.
 *
 * Streaming passes through untouched in both directions (SSE spec-event
 * streams, multi-megabyte plugin-ZIP uploads). WebSockets are NOT proxied
 * here — route handlers cannot upgrade a connection. The canvas socket this
 * front advertises is relayed one level below Next, by the image's entry
 * point (`scripts/runtime/canvas-ws-proxy.mjs`, started by
 * `scripts/runtime/idaria-server.mjs`).
 */

/** Hop-by-hop headers never travel through a proxy (RFC 9110 §7.6.1). */
const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

/**
 * idaria-admin#73 — request headers this hop answers itself and never relays.
 * `Expect: 100-continue` is a hop-level handshake: the Next server already
 * sent the client its `100 Continue`, and Node's fetch (undici) refuses any
 * request carrying `Expect` with `NotSupportedError`. curl adds it to every
 * body over 1 MB, so relaying it broke large uploads with a bare 500.
 */
const NOT_RELAYED = new Set(["expect"]);

export { PROXY_UPSTREAM_FAILED_CODE };

type RouteContext = { params: Promise<{ path?: string[] }> };

export function createMiddlewareProxy(
  targetPrefix: "/api" | "/p",
): (req: NextRequest, ctx: RouteContext) => Promise<Response> {
  return async function proxy(req, ctx) {
    // Resolved per request, never at module scope — module scope would
    // re-freeze the value at boot and reintroduce a flavour of the bug.
    const base = process.env["MIDDLEWARE_URL"] ?? "http://localhost:3979";
    const { path = [] } = await ctx.params;
    const target =
      base +
      targetPrefix +
      path.map((segment) => `/${encodeURIComponent(segment)}`).join("") +
      req.nextUrl.search;

    const headers = new Headers();
    req.headers.forEach((value, key) => {
      // `host` must be the upstream's own; fetch derives it from the URL.
      if (HOP_BY_HOP.has(key) || NOT_RELAYED.has(key) || key === "host") return;
      // Set below from this hop's declared scheme, never relayed: the
      // middleware decides the auth cookies' `Secure` flag from this header
      // (#1310, §10o), so a browser must not be able to pick it.
      if (key === "x-forwarded-proto") return;
      // Same for the host: set below from the `Host` this hop received.
      if (key === "x-forwarded-host") return;
      headers.set(key, value);
    });
    headers.set("x-forwarded-proto", publicScheme());
    // Deliberate divergence from the kernel's old copy of this proxy, which
    // relayed the browser's `X-Forwarded-Host`: the middleware builds links
    // and cookie scope from it, so a client must not choose it. Matches
    // `scripts/runtime/canvas-ws-proxy.mjs`. `X-Forwarded-For` stays as is.
    headers.set(
      "x-forwarded-host",
      req.headers.get("host") ?? req.nextUrl.host,
    );

    const hasBody = req.method !== "GET" && req.method !== "HEAD";
    // #1846 — a body over the proxy limit arrives truncated; relaying it
    // fails on the Content-Length mismatch and surfaced as a bare 500. Say
    // what happened instead, in the same envelope the middleware uses.
    const declaredLength = Number(req.headers.get("content-length") ?? "0");
    if (hasBody && declaredLength > PROXY_MAX_BODY_BYTES) {
      return Response.json(
        {
          code: "upload.too_large",
          message: `request body exceeds the ${String(PROXY_MAX_BODY_BYTES)}-byte limit`,
        },
        { status: 413 },
      );
    }
    let upstream: Response;
    try {
      upstream = await fetch(target, {
        method: req.method,
        headers,
        body: hasBody ? req.body : undefined,
        // Redirects (e.g. the OAuth broker) pass through to the browser
        // unchanged, mirroring the old rewrite behaviour.
        redirect: "manual",
        cache: "no-store",
        signal: req.signal,
        // Node requires the half-duplex opt-in to stream request bodies.
        ...(hasBody ? { duplex: "half" } : {}),
      } as RequestInit);
    } catch (err) {
      // The client went away: nobody is left to answer.
      if (req.signal.aborted) throw err;
      // idaria-admin#73 — a relay that fails (core down, refused request)
      // answers in the core's envelope instead of a bare 500. The cause
      // stays in the server log; the client gets no internal error text.
      // The encoded path (no query): a decoded segment could carry a line break.
      const loggedPath = new URL(target).pathname;
      console.error(
        `[bot-api proxy] relay to the core failed (${req.method} ${loggedPath}):`,
        relayFailureText(err),
      );
      return Response.json(
        {
          code: PROXY_UPSTREAM_FAILED_CODE,
          message: "the request could not be relayed to the core",
        },
        { status: 502 },
      );
    }

    const resHeaders = new Headers();
    upstream.headers.forEach((value, key) => {
      if (HOP_BY_HOP.has(key)) return;
      // fetch already decoded the body; the upstream's encoding headers
      // would corrupt the re-served response.
      if (key === "content-encoding" || key === "content-length") return;
      // Multi-valued; folded by forEach. Re-added individually below.
      if (key === "set-cookie") return;
      resHeaders.set(key, value);
    });
    for (const cookie of upstream.headers.getSetCookie()) {
      resHeaders.append("set-cookie", cookie);
    }

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: resHeaders,
    });
  };
}

/** The error and its cause (undici wraps the real one) for the server log.
 *  A dual-stack connect failure is an AggregateError with an empty message:
 *  its inner errors carry the codes (ECONNREFUSED per address). */
function relayFailureText(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const cause =
    err.cause === undefined ? "" : ` (cause: ${describeCause(err.cause)})`;
  return `${err.name}: ${err.message}${cause}`;
}

function describeCause(cause: unknown): string {
  if (!(cause instanceof Error)) return String(cause);
  const code = (cause as { code?: unknown }).code;
  const head = `${cause.name}${typeof code === "string" ? ` ${code}` : ""}: ${cause.message}`;
  if (!(cause instanceof AggregateError)) return head;
  return `${head} [${cause.errors.map((inner: unknown) => describeCause(inner)).join("; ")}]`;
}
