import { describe, expect, it } from "vitest";

import { PROXY_UPSTREAM_FAILED_CODE } from "@/lib/core/proxy-error-code";

import { failedResponseText } from "./stream-runner";

/**
 * idaria-admin#73 — when the `/bot-api` proxy cannot reach the core it answers
 * 502 in the core's envelope. The chat shows the localized proxy text with its
 * hint, not the proxy's English message.
 */
const deps = {
  t: ((key: string, values?: Record<string, unknown>) =>
    `${key}:${JSON.stringify(values ?? {})}`) as never,
  store: { patch: () => undefined } as never,
};

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

describe("failedResponseText", () => {
  it("shows the localized proxy text for the proxy's own 502", async () => {
    const text = await failedResponseText(
      json(502, {
        code: PROXY_UPSTREAM_FAILED_CODE,
        message: "the request could not be relayed to the core",
      }),
      "s1",
      deps,
    );
    expect(text).toBe('error.proxy:{"status":502}');
  });

  it("CONTROL: another JSON error keeps its own message", async () => {
    const text = await failedResponseText(
      json(400, { code: "chat.invalid", message: "the message is empty" }),
      "s1",
      deps,
    );
    expect(text).toBe("the message is empty");
  });
});
