import type { NextRequest } from "next/server";

import { publicScheme } from "@/lib/core/public-scheme";

/**
 * A failed `/bot-api/*` answer that the browser itself navigated to (the
 * IdP's redirect back to a sign-in callback, a link, the address bar) would
 * show the middleware's raw text or JSON as a bare page. This turns such an
 * answer into a redirect to a page in the admin's own design. `fetch` calls
 * are left alone: their callers render the error themselves.
 *
 * The URL carries only the error code and, for sign-ins, the provider id.
 * The middleware's message can name the e-mail address, so it travels in a
 * short-lived HttpOnly cookie scoped to `/login`, never in the URL.
 */

export const AUTH_PATH_PREFIX = "/bot-api/v1/auth/";
export const REQUEST_FAILED_PATH = "/request-failed";
export const SIGN_IN_FAILURE_COOKIE = "idaria_sign_in_failure";

/** Sign-in failures without a code of their own. */
export const AUTH_FALLBACK_CODE = "auth.callback_failed";
/** The middleware's plain-text answer when the pending-state cookie is gone. */
export const AUTH_STATE_MISSING_CODE = "auth.state_missing";

/** The pre-multi-provider callback path, pinned to Entra by the middleware. */
/**
 * The MCP server OAuth callback answers a failure with the core's own
 * localized page. It is public (see `src/proxy.ts`), so its visitor may have
 * no session, and `/request-failed` would bounce them to the login form.
 */
const OWN_FAILURE_PAGE_PATH = "/bot-api/v1/operator/mcp-oauth/callback";

const LEGACY_CALLBACK_PATH = "/bot-api/v1/auth/callback";
const LEGACY_CALLBACK_PROVIDER = "entra";

const CODE_PATTERN = /^[a-z][a-z0-9_]*(?:\.[a-z0-9_]+)+$/i;
const TEXT_CODE_PATTERN = /^([a-z][a-z0-9_]*(?:\.[a-z0-9_]+)+):\s*/i;
const PROVIDER_PATTERN = /^[a-z0-9][a-z0-9_-]{0,39}$/i;
const PROVIDER_PATH_PATTERN = /^\/bot-api\/v1\/auth\/login\/([^/]+)\//;
const EMAIL_PATTERN = /[^\s@<>"'(),;:]+@[^\s@<>"'(),;:]+\.[a-z]{2,}/i;
const MAX_CODE_LENGTH = 80;
const MAX_BODY_CHARS = 4096;
const MAX_MESSAGE_CHARS = 500;
const SIGN_IN_FAILURE_MAX_AGE_S = 300;

export type Failure = { code: string | null; message: string | null };

export type SignInFailure = {
  code: string;
  provider: string | null;
  email: string | null;
  message: string | null;
};

/** A middleware error code such as `auth.unknown_user`, or `null`. */
export function sanitiseFailureCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (value.length > MAX_CODE_LENGTH || !CODE_PATTERN.test(value)) return null;
  return value;
}

/** An auth provider id such as `entra`, or `null`. */
export function sanitiseProviderId(value: unknown): string | null {
  if (typeof value !== "string" || !PROVIDER_PATTERN.test(value)) return null;
  return value;
}

/** True for a top-level page load, false for `fetch`, iframes and the like. */
export function isDocumentNavigation(req: Request): boolean {
  if (req.method === "HEAD") return false;
  const mode = req.headers.get("sec-fetch-mode");
  if (mode !== null) {
    const dest = req.headers.get("sec-fetch-dest");
    return mode === "navigate" && (dest === null || dest === "document");
  }
  // Browsers without Fetch Metadata: only a page load asks for HTML first.
  return req.headers.get("accept")?.startsWith("text/html") ?? false;
}

function shortMessage(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text ? text.slice(0, MAX_MESSAGE_CHARS) : null;
}

/** Code and message of a middleware error body, JSON or `auth.<code>: …`. */
export function failureOf(body: string): Failure {
  const trimmed = body.trim();
  if (trimmed.startsWith("{")) {
    const parsed = parseJson(trimmed);
    if (parsed) {
      return {
        code: sanitiseFailureCode(parsed.code),
        message: shortMessage(parsed.message),
      };
    }
  }
  const match = TEXT_CODE_PATTERN.exec(trimmed);
  if (match) {
    return {
      code: sanitiseFailureCode(match[1]),
      message: shortMessage(trimmed.slice(match[0].length)),
    };
  }
  return {
    code: trimmed.includes("pending-state") ? AUTH_STATE_MISSING_CODE : null,
    message: shortMessage(trimmed),
  };
}

function parseJson(body: string): { code?: unknown; message?: unknown } | null {
  try {
    const parsed: unknown = JSON.parse(body);
    return typeof parsed === "object" && parsed !== null ? parsed : null;
  } catch {
    return null;
  }
}

/** The auth provider a sign-in path belongs to, or `null`. */
export function providerOf(pathname: string): string | null {
  if (pathname === LEGACY_CALLBACK_PATH) return LEGACY_CALLBACK_PROVIDER;
  const match = PROVIDER_PATH_PATTERN.exec(pathname);
  return match ? sanitiseProviderId(decodeURIComponent(match[1] ?? "")) : null;
}

/** Where a failed navigation to `pathname` lands instead. */
export function failureTarget(
  pathname: string,
  status: number,
  code: string | null,
): string {
  if (pathname.startsWith(AUTH_PATH_PREFIX)) {
    const params = new URLSearchParams({ error: code ?? AUTH_FALLBACK_CODE });
    const provider = providerOf(pathname);
    if (provider) params.set("provider", provider);
    return `/login?${params.toString()}`;
  }
  const params = new URLSearchParams({ status: String(status) });
  if (code) params.set("code", code);
  return `${REQUEST_FAILED_PATH}?${params.toString()}`;
}

function signInFailureCookie(code: string, message: string): string {
  const value = Buffer.from(JSON.stringify({ code, message })).toString(
    "base64url",
  );
  const secure = publicScheme() === "https" ? "; Secure" : "";
  return `${SIGN_IN_FAILURE_COOKIE}=${value}; Path=/login; Max-Age=${String(SIGN_IN_FAILURE_MAX_AGE_S)}; HttpOnly; SameSite=Lax${secure}`;
}

/**
 * The middleware's message for the sign-in failure `code`, from the cookie
 * set on the redirect. A cookie left over from an earlier failure with
 * another code is ignored.
 */
export function readSignInFailure(
  cookie: string | undefined,
  code: string,
  provider: string | null,
): SignInFailure {
  const failure: SignInFailure = { code, provider, email: null, message: null };
  if (!cookie) return failure;
  const stored = parseJson(Buffer.from(cookie, "base64url").toString("utf8"));
  if (!stored || stored.code !== code) return failure;
  const message = shortMessage(stored.message);
  return {
    ...failure,
    message,
    email: message ? (EMAIL_PATTERN.exec(message)?.[0] ?? null) : null,
  };
}

/** Pass `res` through, unless it is a failed answer to a page load. */
export async function catchNavigationFailure(
  req: NextRequest,
  res: Response,
): Promise<Response> {
  // No exception for `text/html`: Express labels `res.send(string)` as HTML,
  // which is exactly how the middleware answers a failed sign-in callback.
  if (res.status < 400 || !isDocumentNavigation(req)) return res;

  if (
    req.nextUrl.pathname === OWN_FAILURE_PAGE_PATH &&
    (res.headers.get("content-type")?.startsWith("text/html") ?? false)
  ) {
    return res;
  }

  const body = await res
    .text()
    .then((text) => text.slice(0, MAX_BODY_CHARS))
    .catch(() => "");
  const { pathname } = req.nextUrl;
  const failure = failureOf(body);
  const headers = new Headers({
    location: failureTarget(pathname, res.status, failure.code),
    "cache-control": "no-store",
  });
  for (const cookie of res.headers.getSetCookie()) {
    headers.append("set-cookie", cookie);
  }
  if (pathname.startsWith(AUTH_PATH_PREFIX) && failure.message) {
    headers.append(
      "set-cookie",
      signInFailureCookie(failure.code ?? AUTH_FALLBACK_CODE, failure.message),
    );
  }
  return new Response(null, { status: 303, headers });
}
