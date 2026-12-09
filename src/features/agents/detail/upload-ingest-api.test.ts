import { afterEach, describe, expect, it, vi } from "vitest";

/** ADR-0433 — the setting reads as a turn does, and the save sends the revision. */

function stubFetch(body: unknown): ReturnType<typeof vi.fn> {
  const spy = vi.fn(
    async () =>
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
  );
  vi.stubGlobal("fetch", spy);
  return spy;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("agent upload ingest (ADR-0433)", () => {
  it("reads anything but an explicit on as off", async () => {
    stubFetch({ slug: "finance", upload_ingest: "maybe", revision: 4 });
    const { getAgentUploadIngest } = await import("./upload-ingest-api");
    expect(await getAgentUploadIngest("finance")).toEqual({
      slug: "finance",
      upload_ingest: "off",
      revision: 4,
    });
  });

  it("saves the value with the expected revision", async () => {
    const spy = stubFetch({ ok: true, upload_ingest: "off", revision: 5 });
    const { setAgentUploadIngest } = await import("./upload-ingest-api");
    await setAgentUploadIngest("finance", "off", 4);
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/agents/finance/upload-ingest");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(String(init.body))).toEqual({
      upload_ingest: "off",
      expected_revision: 4,
    });
  });
});
