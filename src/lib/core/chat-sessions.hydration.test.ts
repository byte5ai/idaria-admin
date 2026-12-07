/**
 * #2461 (core ADR-0397) — hydration never pushes another installation's
 * chats, takes over the legacy cache only for chats the server knows, and
 * still catches up a chat whose first PUT failed.
 */
import { act, createElement, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { releaseChatCachesOnSignOut } from "./chat-cache-key";
import { useChatSessions, type UseChatSessionsResult } from "./chat-sessions";

const HERE = "inst-here";
const OLD = "inst-old";
const ME = "acct-1";
const T0 = 1_700_000_000_000;

interface Summary {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messageCount: number;
}

function chat(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    title: `Chat ${id}`,
    createdAt: T0,
    updatedAt: T0,
    messages: [
      { id: `${id}-m1`, role: "user", content: `text of ${id}`, startedAt: T0 },
    ],
    ...extra,
  };
}

interface Put {
  id: string;
  instance: string | null;
}

function installServer(server: {
  sessions: ReturnType<typeof chat>[];
  /** How the list answers: normally, with an HTTP error, or not at all. */
  list?: "ok" | "error" | "unreachable";
  /** Stored but not listed (an unreadable file the list skips). */
  unlisted?: ReturnType<typeof chat>[];
}): Put[] {
  const puts: Put[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), {
          status,
          headers: { "content-type": "application/json" },
        });
      if (url === "/bot-api/chat/sessions" && method === "GET") {
        if (server.list === "unreachable") throw new TypeError("fetch failed");
        if (server.list === "error")
          return json({ error: "chat_unavailable" }, 503);
        const sessions: Summary[] = server.sessions.map((s) => ({
          id: s.id,
          title: s.title,
          createdAt: s.createdAt,
          updatedAt: s.updatedAt,
          messageCount: s.messages.length,
        }));
        return json({ sessions, instanceId: HERE, accountId: ME });
      }
      const m = /^\/bot-api\/chat\/sessions\/([^/]+)$/.exec(url);
      if (m && method === "GET") {
        const found = [...server.sessions, ...(server.unlisted ?? [])].find(
          (s) => s.id === decodeURIComponent(m[1] ?? ""),
        );
        return found ? json(found) : json({ error: "not_found" }, 404);
      }
      if (m && method === "PUT") {
        const headers = new Headers(init?.headers);
        const instance = headers.get("x-idaria-instance");
        puts.push({ id: decodeURIComponent(m[1] ?? ""), instance });
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        expect(body["ackedBy"]).toBeUndefined();
        return json({
          ok: true,
          session: body,
          instanceId: HERE,
          accountId: ME,
        });
      }
      return json({ error: "not_found" }, 404);
    }),
  );
  return puts;
}

let root: Root;
let container: HTMLDivElement;
let latest: UseChatSessionsResult | null = null;

function Probe({ report }: { report: (r: UseChatSessionsResult) => void }) {
  const result = useChatSessions();
  useEffect(() => {
    report(result);
  });
  return null;
}

async function hydrate(): Promise<UseChatSessionsResult> {
  container = document.createElement("div");
  root = createRoot(container);
  await act(async () => {
    root.render(
      createElement(Probe, {
        report: (r) => {
          latest = r;
        },
      }),
    );
  });
  for (let i = 0; i < 20 && latest?.hydrating; i += 1) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 5));
    });
  }
  // Let fire-and-forget PUTs and the debounced cache write settle.
  await act(async () => {
    await new Promise((r) => setTimeout(r, 300));
  });
  if (!latest) throw new Error("hook did not render");
  return latest;
}

const hereKey = `idaria-chat-sessions:${HERE}:${ME}`;
const hereActiveKey = `idaria-chat-active-id:${HERE}:${ME}`;
const oldKey = `idaria-chat-sessions:${OLD}:${ME}`;
const readCache = (key: string) =>
  JSON.parse(window.localStorage.getItem(key) ?? "[]") as Array<{
    id: string;
    ackedBy?: string;
  }>;

describe("#2461 — chat hydration and the installation", () => {
  beforeEach(() => {
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    window.localStorage.clear();
    latest = null;
  });

  afterEach(() => {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  });

  it("never reads or pushes the cache of another installation", async () => {
    window.localStorage.setItem(
      oldKey,
      JSON.stringify([chat("old-1", { ackedBy: OLD }), chat("old-2")]),
    );
    const puts = installServer({ sessions: [] });
    const result = await hydrate();
    expect(result.sessions.map((s) => s.id)).not.toContain("old-1");
    expect(result.sessions.map((s) => s.id)).not.toContain("old-2");
    expect(puts.map((p) => p.id)).not.toContain("old-1");
    expect(puts.map((p) => p.id)).not.toContain("old-2");
    // The fresh empty chat is written for this installation only.
    expect(puts.every((p) => p.instance === HERE)).toBe(true);
    // The other installation's cache is removed from this browser.
    expect(window.localStorage.getItem(oldKey)).toBeNull();
  });

  it("takes over the legacy cache only for chats the server knows", async () => {
    window.localStorage.setItem(
      "odoo-bot-chat-sessions",
      JSON.stringify([chat("known"), chat("foreign")]),
    );
    const puts = installServer({ sessions: [chat("known")] });
    const result = await hydrate();
    expect(result.sessions.map((s) => s.id)).toEqual(["known"]);
    expect(puts.map((p) => p.id)).not.toContain("foreign");
    expect(window.localStorage.getItem("odoo-bot-chat-sessions")).toBeNull();
    expect(readCache(hereKey)).toEqual([
      expect.objectContaining({ id: "known", ackedBy: HERE }),
    ]);
  });

  it("catches up a chat whose first PUT failed", async () => {
    window.localStorage.setItem(hereKey, JSON.stringify([chat("unsent")]));
    const puts = installServer({ sessions: [] });
    const result = await hydrate();
    expect(result.sessions.map((s) => s.id)).toEqual(["unsent"]);
    expect(puts).toContainEqual({ id: "unsent", instance: HERE });
    expect(readCache(hereKey)).toEqual([
      expect.objectContaining({ id: "unsent", ackedBy: HERE }),
    ]);
  });

  it("drops an acknowledged chat the server no longer has", async () => {
    window.localStorage.setItem(
      hereKey,
      JSON.stringify([
        chat("deleted-elsewhere", { ackedBy: HERE }),
        chat("kept", { ackedBy: HERE }),
      ]),
    );
    const puts = installServer({ sessions: [chat("kept")] });
    const result = await hydrate();
    expect(result.sessions.map((s) => s.id)).toEqual(["kept"]);
    expect(puts.map((p) => p.id)).not.toContain("deleted-elsewhere");
  });

  it("shows no cache without a list answer, however the list fails", async () => {
    for (const list of ["error", "unreachable"] as const) {
      window.localStorage.clear();
      window.localStorage.setItem(hereKey, JSON.stringify([chat("cached")]));
      const puts = installServer({ sessions: [], list });
      const result = await hydrate();
      expect(result.sessions.map((s) => s.id)).not.toContain("cached");
      expect(puts).toEqual([]);
      act(() => root.unmount());
    }
    // afterEach unmounts once more.
    root = createRoot(document.createElement("div"));
  });

  it("records the acknowledgement of a catch-up PUT even while other chats load", async () => {
    window.localStorage.setItem(hereKey, JSON.stringify([chat("unsent")]));
    installServer({ sessions: [chat("remote-a"), chat("remote-b")] });
    await hydrate();
    expect(readCache(hereKey)).toContainEqual(
      expect.objectContaining({ id: "unsent", ackedBy: HERE }),
    );
  });

  it("keeps an acknowledged chat the list skips but the server still has", async () => {
    window.localStorage.setItem(
      hereKey,
      JSON.stringify([chat("unreadable-in-list", { ackedBy: HERE })]),
    );
    const puts = installServer({
      sessions: [],
      unlisted: [chat("unreadable-in-list")],
    });
    const result = await hydrate();
    expect(result.sessions.map((s) => s.id)).toEqual(["unreadable-in-list"]);
    expect(puts.map((p) => p.id)).not.toContain("unreadable-in-list");
  });

  it("removes the caches of other accounts of this installation (#53)", async () => {
    const otherKey = `idaria-chat-sessions:${HERE}:acct-2`;
    const otherActive = `idaria-chat-active-id:${HERE}:acct-2`;
    window.localStorage.setItem(otherKey, JSON.stringify([chat("theirs")]));
    window.localStorage.setItem(otherActive, "theirs");
    window.localStorage.setItem(hereKey, JSON.stringify([chat("mine")]));
    const puts = installServer({ sessions: [chat("mine")] });
    const result = await hydrate();
    expect(result.sessions.map((s) => s.id)).toEqual(["mine"]);
    expect(puts.map((p) => p.id)).not.toContain("theirs");
    expect(window.localStorage.getItem(otherKey)).toBeNull();
    expect(window.localStorage.getItem(otherActive)).toBeNull();
    expect(readCache(hereKey).map((s) => s.id)).toEqual(["mine"]);
  });

  it("writes no cache after a sign-out released it (#53)", async () => {
    installServer({ sessions: [chat("mine")] });
    const result = await hydrate();
    expect(window.localStorage.getItem(hereKey)).not.toBeNull();
    await act(async () => {
      releaseChatCachesOnSignOut();
      // A change after the sign-out would be written 250 ms later.
      result.createSession();
      await new Promise((r) => setTimeout(r, 300));
    });
    expect(window.localStorage.getItem(hereKey)).toBeNull();
    expect(window.localStorage.getItem(hereActiveKey)).toBeNull();
  });

  it("stops writing once another tab removed the cache (#53)", async () => {
    installServer({ sessions: [chat("mine")] });
    const result = await hydrate();
    await act(async () => {
      // Another tab signed out: its removal reaches this tab as an event.
      window.localStorage.removeItem(hereKey);
      window.localStorage.removeItem(hereActiveKey);
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: hereKey,
          oldValue: "[]",
          newValue: null,
          storageArea: window.localStorage,
        }),
      );
      // A new chat becomes the active one, which is written at once.
      result.setActive(result.createSession().id);
      await new Promise((r) => setTimeout(r, 300));
    });
    expect(window.localStorage.getItem(hereKey)).toBeNull();
    expect(window.localStorage.getItem(hereActiveKey)).toBeNull();
  });

  it("takes over the legacy active chat", async () => {
    window.localStorage.setItem(
      "odoo-bot-chat-sessions",
      JSON.stringify([chat("first"), chat("second")]),
    );
    window.localStorage.setItem("odoo-bot-chat-active-id", "second");
    window.localStorage.setItem("odoo-bot-scope", "old-scope");
    installServer({ sessions: [chat("first"), chat("second")] });
    const result = await hydrate();
    expect(result.activeId).toBe("second");
    expect(window.localStorage.getItem("odoo-bot-chat-active-id")).toBeNull();
    expect(window.localStorage.getItem("odoo-bot-scope")).toBeNull();
  });
});
