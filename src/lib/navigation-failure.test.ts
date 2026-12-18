import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import {
  catchNavigationFailure,
  failureOf,
  failureTarget,
  isDocumentNavigation,
  providerOf,
  readSignInFailure,
  sanitiseFailureCode,
} from "./navigation-failure";

const CALLBACK = "http://admin.test/bot-api/v1/auth/login/entra/cb?code=x";

const NAVIGATE = {
  "sec-fetch-mode": "navigate",
  "sec-fetch-dest": "document",
  accept: "text/html,application/xhtml+xml",
};

function request(url: string, headers: Record<string, string> = NAVIGATE) {
  return new NextRequest(url, { headers });
}

describe("isDocumentNavigation", () => {
  it("accepts a top-level page load", () => {
    expect(isDocumentNavigation(request(CALLBACK))).toBe(true);
  });

  it("rejects fetch calls and iframes", () => {
    expect(
      isDocumentNavigation(
        request(CALLBACK, {
          "sec-fetch-mode": "cors",
          "sec-fetch-dest": "empty",
        }),
      ),
    ).toBe(false);
    expect(
      isDocumentNavigation(
        request(CALLBACK, {
          "sec-fetch-mode": "navigate",
          "sec-fetch-dest": "iframe",
        }),
      ),
    ).toBe(false);
  });

  it("falls back to Accept without Fetch Metadata", () => {
    expect(
      isDocumentNavigation(request(CALLBACK, { accept: "text/html" })),
    ).toBe(true);
    expect(
      isDocumentNavigation(request(CALLBACK, { accept: "application/json" })),
    ).toBe(false);
  });
});

describe("failureOf", () => {
  it("reads the middleware's `auth.<code>: message` text", () => {
    expect(
      failureOf(
        "auth.unknown_user: email someone@example.com is not on the entra whitelist",
      ),
    ).toEqual({
      code: "auth.unknown_user",
      message: "email someone@example.com is not on the entra whitelist",
    });
  });

  it("reads a JSON envelope", () => {
    expect(failureOf('{"code":"oauth.denied","message":"x"}')).toEqual({
      code: "oauth.denied",
      message: "x",
    });
  });

  it("names a lost pending-state cookie", () => {
    expect(
      failureOf("missing pending-state cookie (session expired?)").code,
    ).toBe("auth.state_missing");
  });

  it("keeps the text of anything else, without a code", () => {
    expect(failureOf("Internal Server Error")).toEqual({
      code: null,
      message: "Internal Server Error",
    });
    expect(failureOf('{"code":"<script>"}').code).toBeNull();
  });
});

describe("providerOf", () => {
  it("reads the provider from sign-in paths", () => {
    expect(providerOf("/bot-api/v1/auth/login/entra/cb")).toBe("entra");
    expect(providerOf("/bot-api/v1/auth/login/google/start")).toBe("google");
    expect(providerOf("/bot-api/v1/auth/callback")).toBe("entra");
    expect(providerOf("/bot-api/v1/auth/me")).toBeNull();
    expect(providerOf("/bot-api/v1/auth/login/a%20b/cb")).toBeNull();
  });
});

describe("readSignInFailure", () => {
  const cookie = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");

  it("reads message and e-mail for the matching code", () => {
    expect(
      readSignInFailure(
        cookie({
          code: "auth.unknown_user",
          message: "email someone@example.com is not on the entra whitelist",
        }),
        "auth.unknown_user",
        "entra",
      ),
    ).toEqual({
      code: "auth.unknown_user",
      provider: "entra",
      email: "someone@example.com",
      message: "email someone@example.com is not on the entra whitelist",
    });
  });

  it("ignores a cookie left over from another failure", () => {
    expect(
      readSignInFailure(
        cookie({ code: "auth.idp_error", message: "x" }),
        "auth.unknown_user",
        null,
      ).message,
    ).toBeNull();
    expect(
      readSignInFailure("not-json", "auth.unknown_user", null).message,
    ).toBeNull();
  });
});

describe("sanitiseFailureCode", () => {
  it("keeps codes and drops everything else", () => {
    expect(sanitiseFailureCode("auth.unknown_user")).toBe("auth.unknown_user");
    expect(sanitiseFailureCode("unknown_user")).toBeNull();
    expect(sanitiseFailureCode("auth.x y")).toBeNull();
    expect(sanitiseFailureCode(["auth.a"])).toBeNull();
  });
});

describe("failureTarget", () => {
  it("sends sign-in failures to the login page", () => {
    expect(
      failureTarget(
        "/bot-api/v1/auth/login/entra/cb",
        401,
        "auth.unknown_user",
      ),
    ).toBe("/login?error=auth.unknown_user&provider=entra");
    expect(failureTarget("/bot-api/v1/auth/callback", 502, null)).toBe(
      "/login?error=auth.callback_failed&provider=entra",
    );
    expect(failureTarget("/bot-api/v1/auth/me", 401, "auth.missing")).toBe(
      "/login?error=auth.missing",
    );
  });

  it("sends every other failure to the request-failed page", () => {
    expect(failureTarget("/bot-api/v1/plugins/x/oauth/cb", 502, null)).toBe(
      "/request-failed?status=502",
    );
    expect(failureTarget("/bot-api/v1/x", 403, "acl.denied")).toBe(
      "/request-failed?status=403&code=acl.denied",
    );
  });
});

describe("catchNavigationFailure", () => {
  it("redirects a failed callback and keeps the message out of the URL", async () => {
    const upstream = new Response(
      "auth.unknown_user: email someone@example.com is not on the entra whitelist",
      // Express labels `res.send(string)` as HTML.
      { status: 401, headers: { "content-type": "text/html; charset=utf-8" } },
    );
    const res = await catchNavigationFailure(request(CALLBACK), upstream);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(
      "/login?error=auth.unknown_user&provider=entra",
    );
    expect(await res.text()).toBe("");
    const [failureCookie] = res.headers.getSetCookie();
    expect(failureCookie).toMatch(
      /^idaria_sign_in_failure=[\w-]+; Path=\/login; Max-Age=300; HttpOnly; SameSite=Lax/,
    );
    const value = failureCookie?.split(";")[0]?.split("=")[1];
    expect(readSignInFailure(value, "auth.unknown_user", "entra").email).toBe(
      "someone@example.com",
    );
  });

  it("keeps Set-Cookie headers on the redirect", async () => {
    const headers = new Headers({ "content-type": "application/json" });
    headers.append("set-cookie", "a=1; Path=/");
    headers.append("set-cookie", "b=2; Path=/");
    const res = await catchNavigationFailure(
      request(CALLBACK),
      new Response('{"code":"auth.idp_error"}', { status: 502, headers }),
    );
    expect(res.headers.getSetCookie().slice(0, 2)).toEqual([
      "a=1; Path=/",
      "b=2; Path=/",
    ]);
  });

  it("leaves the MCP OAuth callback's own failure page alone", async () => {
    const url =
      "http://admin.test/bot-api/v1/operator/mcp-oauth/callback?code=x&state=y";
    const page = new Response("<!doctype html><h2>Failed</h2>", {
      status: 400,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
    expect(await catchNavigationFailure(request(url), page)).toBe(page);

    // A relay failure on the same path has no page of its own.
    const relay = new Response('{"code":"proxy.upstream_failed"}', {
      status: 502,
      headers: { "content-type": "application/json" },
    });
    const res = await catchNavigationFailure(request(url), relay);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(
      "/request-failed?status=502&code=proxy.upstream_failed",
    );
  });

  it("passes successes, redirects and fetch calls through", async () => {
    const ok = new Response("{}", { status: 200 });
    expect(await catchNavigationFailure(request(CALLBACK), ok)).toBe(ok);

    const redirect = new Response(null, {
      status: 302,
      headers: { location: "/" },
    });
    expect(await catchNavigationFailure(request(CALLBACK), redirect)).toBe(
      redirect,
    );

    const failed = new Response('{"code":"auth.missing"}', { status: 401 });
    const fetchCall = request(CALLBACK, {
      "sec-fetch-mode": "cors",
      "sec-fetch-dest": "empty",
    });
    expect(await catchNavigationFailure(fetchCall, failed)).toBe(failed);
  });
});
