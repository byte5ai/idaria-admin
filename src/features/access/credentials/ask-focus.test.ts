import { describe, expect, it } from "vitest";

import { askFocusId } from "./ask-focus";

describe("askFocusId", () => {
  it("keeps an opaque server id", () => {
    expect(askFocusId("ask_01.J:x-y")).toBe("ask_01.J:x-y");
  });

  it("ignores a missing, empty, too long or unsafe value", () => {
    expect(askFocusId(null)).toBeNull();
    expect(askFocusId("")).toBeNull();
    expect(askFocusId("a".repeat(129))).toBeNull();
    expect(askFocusId("a b")).toBeNull();
    expect(askFocusId("<script>")).toBeNull();
  });
});
