import { describe, expect, it } from "vitest";

import type { ChatSession, Message } from "@/lib/core/chat-sessions";

import {
  chatActivities,
  pluginsCalled,
  runningChats,
} from "./canvas-chat-activity";

function tool(id: string, pluginId?: string) {
  return {
    id,
    name: id,
    ...(pluginId
      ? { agent: { id: pluginId, label: pluginId, tone: "cyan" as const } }
      : {}),
  };
}

function session(id: string, messages: Message[]): ChatSession {
  return { id, title: "", messages, createdAt: 0, updatedAt: 0 };
}

function answer(patch: Partial<Message>): Message {
  return { id: "a", role: "assistant", content: "", startedAt: 0, ...patch };
}

describe("pluginsCalled", () => {
  it("names each plugin of the answer being written once", () => {
    const running = session("s", [
      answer({
        streaming: true,
        tools: [tool("t1", "odoo"), tool("t2", "odoo"), tool("t3", "jira")],
      }),
    ]);
    expect(pluginsCalled(running)).toEqual(["odoo", "jira"]);
  });

  it("leaves out helper tools, which no plugin owns", () => {
    const running = session("s", [
      answer({ streaming: true, tools: [tool("memory")] }),
    ]);
    expect(pluginsCalled(running)).toEqual([]);
  });

  it("is empty once the answer is finished, and without a chat", () => {
    const done = session("s", [answer({ tools: [tool("t1", "odoo")] })]);
    expect(pluginsCalled(done)).toEqual([]);
    expect(pluginsCalled(undefined)).toEqual([]);
  });
});

describe("runningChats", () => {
  const sessions = [
    session("s1", [answer({ streaming: true, tools: [tool("t", "odoo")] })]),
    session("s2", []),
  ];

  it("keeps the docked chats with a turn in flight", () => {
    const chats = [
      { agentSlug: "a", sessionId: "s1" },
      { agentSlug: "b", sessionId: "s2" },
      { agentSlug: "c", sessionId: null },
    ];
    expect(runningChats(chats, sessions, (id) => id === "s1")).toEqual([
      { sessionId: "s1", agentSlug: "a", pluginIds: ["odoo"] },
    ]);
  });
});

describe("chatActivities", () => {
  const running = [{ sessionId: "s1", agentSlug: "a", pluginIds: ["odoo"] }];

  it("is an activity of the orchestrator on the web channel", () => {
    expect(chatActivities(running, [])).toEqual([
      {
        id: "chat:s1",
        kind: "chat",
        agentSlug: "a",
        channelType: "web",
        channelKey: null,
        pluginIds: ["odoo"],
      },
    ]);
  });

  it("steps back once the instance lists the turn itself", () => {
    const turn = (agentSlug: string, channelType: string) => ({
      id: `turn:${agentSlug}`,
      kind: "turn" as const,
      agentSlug,
      channelType,
      channelKey: null,
    });
    expect(chatActivities(running, [turn("a", "web")])).toEqual([]);
    expect(chatActivities(running, [turn("b", "web")])).toHaveLength(1);
    expect(chatActivities(running, [turn("a", "teams")])).toHaveLength(1);
  });
});
