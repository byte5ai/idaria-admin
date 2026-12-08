import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { getRunItems } from "./api";
import { type RunItemsState, useRunItems } from "./use-run-items";

afterEach(() => vi.unstubAllGlobals());

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

const page = (ids: string[], nextCursor: string | null) => ({
  steps: [
    {
      stepId: "read",
      seq: 1,
      summary: [],
      items: ids.map((id) => ({ id, subject: id, status: "open" })),
      messages: [],
    },
  ],
  nextCursor,
});

describe("getRunItems", () => {
  it("reads a kernel without the route as no typed results", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("Cannot GET", { status: 404 })),
    );
    await expect(getRunItems("w", "r")).resolves.toEqual({ steps: [] });
  });

  it("shows a coded 404 (run not found) as an error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ code: "run_not_found" }, 404)),
    );
    await expect(getRunItems("w", "r")).rejects.toMatchObject({ status: 404 });
  });

  it("sends only the cursor, never an offset", async () => {
    const fetch = vi.fn(async () => json(page([], null)));
    vi.stubGlobal("fetch", fetch);
    await getRunItems("w", "r", { cursor: "c2" });
    const url = String((fetch.mock.calls[0] as unknown[])[0]);
    expect(url).toContain("cursor=c2");
    expect(url).not.toContain("offset");
  });
});

describe("useRunItems", () => {
  it("keeps loaded rows when a page fails and retries that same page", async () => {
    const answers = [
      () => json(page(["a", "b"], "c2")),
      () => json({ code: "internal" }, 500),
      () => json(page(["c"], null)),
    ];
    const fetch = vi.fn(async () => answers.shift()!());
    vi.stubGlobal("fetch", fetch);
    let state: RunItemsState | undefined;
    const Probe = () => {
      state = useRunItems("w", "r", true, "de");
      return null;
    };
    const host = document.createElement("div");
    const root = createRoot(host);
    const settle = () => act(() => new Promise((done) => setTimeout(done, 0)));
    await act(async () => root.render(createElement(Probe)));
    await settle();
    expect(state?.outcomes?.[0]?.items.map((item) => item.id)).toEqual([
      "a",
      "b",
    ]);

    await act(async () => state?.loadMore());
    await settle();
    expect(state?.moreError).toBeDefined();
    expect(state?.outcomes?.flatMap((o) => o.items.map((i) => i.id))).toEqual([
      "a",
      "b",
    ]);

    await act(async () => state?.loadMore());
    await settle();
    expect(state?.moreError).toBeUndefined();
    expect(state?.hasMore).toBe(false);
    expect(state?.outcomes?.flatMap((o) => o.items.map((i) => i.id))).toEqual([
      "a",
      "b",
      "c",
    ]);
    const urls = fetch.mock.calls.map((call) => String((call as unknown[])[0]));
    expect(urls[1]).toContain("cursor=c2");
    expect(urls[2]).toContain("cursor=c2");
    act(() => root.unmount());
  });

  it("drops pages of the old language when the reader's locale changes", async () => {
    const labelled = (ids: string[], nextCursor: string | null) => ({
      ...page(ids, nextCursor),
      steps: page(ids, nextCursor).steps.map((step) => ({
        ...step,
        summary: [
          {
            key: "open",
            label: { en: "without receipt", de: "ohne Beleg" },
            value: ids.length,
          },
        ],
      })),
    });
    const answers = [
      () => json(labelled(["a"], "c2")),
      () => json(labelled(["b"], null)),
      () => json(labelled(["a"], "c2")),
    ];
    const fetch = vi.fn(async () => answers.shift()!());
    vi.stubGlobal("fetch", fetch);
    let state: RunItemsState | undefined;
    const Probe = ({ locale }: { locale: string }) => {
      state = useRunItems("w", "r", true, locale);
      return null;
    };
    const host = document.createElement("div");
    const root = createRoot(host);
    const settle = () => act(() => new Promise((done) => setTimeout(done, 0)));
    await act(async () => root.render(createElement(Probe, { locale: "de" })));
    await settle();
    await act(async () => state?.loadMore());
    await settle();
    expect(state?.outcomes?.map((o) => o.summary[0]?.label)).toEqual([
      "ohne Beleg",
      "ohne Beleg",
    ]);

    await act(async () => root.render(createElement(Probe, { locale: "en" })));
    await settle();
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(state?.outcomes?.map((o) => o.summary[0]?.label)).toEqual([
      "without receipt",
    ]);
    act(() => root.unmount());
  });
});
