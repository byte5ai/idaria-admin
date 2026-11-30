import { describe, expect, it } from "vitest";

import {
  mcpActionId,
  mcpServerOfAction,
  sortByWanted,
  wantedTool,
} from "./mcp-pick";

describe("mcp action ids", () => {
  it("round-trips the server", () => {
    expect(mcpServerOfAction(mcpActionId("srv-1", "list:all"))).toBe("srv-1");
  });
  it("ignores other actions", () => {
    expect(mcpServerOfAction("odoo.search")).toBeNull();
    expect(mcpServerOfAction("mcp:")).toBeNull();
  });
});

describe("tool matching", () => {
  it("takes the last segment of the ref", () => {
    expect(wantedTool("github.Create_Issue")).toBe("create_issue");
    expect(wantedTool(undefined)).toBe("");
  });
  it("puts the match first and keeps the rest in order", () => {
    const tools = [{ name: "a" }, { name: "Create_Issue" }, { name: "b" }];
    expect(sortByWanted(tools, "create_issue").map((t) => t.name)).toEqual([
      "Create_Issue",
      "a",
      "b",
    ]);
  });
});
