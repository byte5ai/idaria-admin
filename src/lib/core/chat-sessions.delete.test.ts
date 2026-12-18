import { act, createElement, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  pendingFilesOf,
  useChatSessions,
  type UseChatSessionsResult,
} from "./chat-sessions";

describe("pendingFilesOf", () => {
  it("reads the count of the generated_files_pending warning", () => {
    expect(
      pendingFilesOf({
        ok: true,
        routinesPaused: 0,
        warnings: [
          { code: "something_else" },
          { code: "generated_files_pending", params: { count: "2" } },
        ],
      }),
    ).toBe(2);
  });

  it("is 0 without that warning", () => {
    expect(pendingFilesOf({ ok: true, routinesPaused: 0 })).toBe(0);
    expect(pendingFilesOf({ warnings: [{ code: "other" }] })).toBe(0);
  });

  it("is 0 for a body of another shape", () => {
    expect(pendingFilesOf(null)).toBe(0);
    expect(pendingFilesOf("ok")).toBe(0);
    expect(pendingFilesOf({ warnings: "x" })).toBe(0);
    expect(
      pendingFilesOf({
        warnings: [{ code: "generated_files_pending", params: { count: "x" } }],
      }),
    ).toBe(0);
    expect(
      pendingFilesOf({ warnings: [{ code: "generated_files_pending" }] }),
    ).toBe(0);
  });
});

const T0 = 1_700_000_000_000;

function chat(id: string) {
  return {
    id,
    title: `Chat ${id}`,
    createdAt: T0,
    updatedAt: T0,
    messages: [
      { id: `${id}-m1`, role: "user", content: `text of ${id}`, startedAt: T0 },
    ],
  };
}

type DeleteAnswer = "ok" | "error" | "unreachable" | "gone";

/** A server holding chats `a` and `b`; `answer.delete` can change per test. */
function installServer(answer: { delete: DeleteAnswer }): string[] {
  const stored = [chat("a"), chat("b")];
  const deletes: string[] = [];
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url === "/bot-api/chat/sessions" && method === "GET") {
        return json({
          sessions: stored.map((s) => ({
            id: s.id,
            title: s.title,
            createdAt: s.createdAt,
            updatedAt: s.updatedAt,
            messageCount: s.messages.length,
          })),
          instanceId: "inst",
          accountId: "acct",
        });
      }
      const m = /^\/bot-api\/chat\/sessions\/([^/]+)$/.exec(url);
      const id = decodeURIComponent(m?.[1] ?? "");
      if (m && method === "GET") {
        const found = stored.find((s) => s.id === id);
        return found ? json(found) : json({ error: "not_found" }, 404);
      }
      if (m && method === "PUT") {
        return json({
          ok: true,
          session: JSON.parse(String(init?.body)) as unknown,
          instanceId: "inst",
          accountId: "acct",
        });
      }
      if (m && method === "DELETE") {
        deletes.push(id);
        if (answer.delete === "unreachable")
          throw new TypeError("fetch failed");
        if (answer.delete === "error")
          return json({ error: "bad_gateway" }, 502);
        if (answer.delete === "gone") return json({ error: "not_found" }, 404);
        return json({ ok: true, routinesPaused: 0 });
      }
      return json({ error: "not_found" }, 404);
    }),
  );
  return deletes;
}

let root: Root;
let latest: UseChatSessionsResult | null = null;

function Probe() {
  const result = useChatSessions();
  useEffect(() => {
    latest = result;
  });
  return null;
}

function current(): UseChatSessionsResult {
  if (!latest) throw new Error("hook did not render");
  return latest;
}

async function hydrate(): Promise<void> {
  root = createRoot(document.createElement("div"));
  await act(async () => {
    root.render(createElement(Probe));
  });
  for (let i = 0; i < 20 && latest?.hydrating; i += 1) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 5));
    });
  }
}

async function remove(
  id: string,
  options?: { silent?: boolean },
): Promise<boolean> {
  let done = false;
  await act(async () => {
    done = await current().deleteSession(id, options);
  });
  return done;
}

const ids = () => current().sessions.map((s) => s.id);

describe("deleteSession", () => {
  beforeEach(() => {
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    window.localStorage.clear();
    latest = null;
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    act(() => root.unmount());
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("drops the chat once the server deleted it", async () => {
    const deletes = installServer({ delete: "ok" });
    await hydrate();
    expect(await remove("a")).toBe(true);
    expect(deletes).toEqual(["a"]);
    expect(ids()).toEqual(["b"]);
    expect(current().deleteFailure).toBeNull();
  });

  it("drops a chat the server no longer has", async () => {
    installServer({ delete: "gone" });
    await hydrate();
    expect(await remove("a")).toBe(true);
    expect(ids()).toEqual(["b"]);
  });

  it.each(["unreachable", "error"] as const)(
    "keeps the chat and says so when the server is %s",
    async (how) => {
      const answer: { delete: DeleteAnswer } = { delete: how };
      installServer(answer);
      await hydrate();
      const before = ids();
      expect(await remove("a")).toBe(false);
      expect(ids()).toEqual(before);
      const first = current().deleteFailure;
      expect(first).not.toBeNull();

      // A second failure is a new notice.
      expect(await remove("a")).toBe(false);
      expect(current().deleteFailure?.id).not.toBe(first?.id);

      // The retry that works removes the chat and the notice.
      answer.delete = "ok";
      expect(await remove("a")).toBe(true);
      expect(ids()).toEqual(["b"]);
      expect(current().deleteFailure).toBeNull();
    },
  );

  // A background turn ends while the DELETE is on its way.
  async function persistDuringDelete(): Promise<number> {
    const server = globalThis.fetch;
    let release = (): void => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const puts: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string, init?: RequestInit) => {
        if (init?.method === "DELETE") await gate;
        if (init?.method === "PUT") puts.push(String(input));
        return server(input, init);
      }),
    );
    let deleted: Promise<boolean> = Promise.resolve(false);
    await act(async () => {
      deleted = current().deleteSession("a");
    });
    await act(async () => {
      current().persistById("a");
    });
    release();
    await act(async () => {
      await deleted;
    });
    return puts.filter((url) => url === "/bot-api/chat/sessions/a").length;
  }

  it("holds a PUT back while the server deletes the chat", async () => {
    installServer({ delete: "ok" });
    await hydrate();
    expect(await persistDuringDelete()).toBe(0);
    expect(ids()).toEqual(["b"]);
  });

  it("sends the held PUT once the server refused the delete", async () => {
    installServer({ delete: "error" });
    await hydrate();
    expect(await persistDuringDelete()).toBe(1);
    expect(ids()).toContain("a");
  });

  it("keeps the chat without a notice when asked to stay silent", async () => {
    installServer({ delete: "unreachable" });
    await hydrate();
    expect(await remove("a", { silent: true })).toBe(false);
    expect(ids()).toContain("a");
    expect(current().deleteFailure).toBeNull();
  });
});
