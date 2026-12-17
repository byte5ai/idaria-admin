import { describe, expect, it } from "vitest";

import {
  FACILITATOR_TABS,
  groupOf,
  parseDetailTab,
  resolveTab,
  STANDARD_TABS,
  TAB_GROUPS,
  tabsFor,
} from "./detail-tabs";

describe("detail tabs", () => {
  it("parses known tabs and falls back to identity", () => {
    expect(parseDetailTab("work")).toBe("work");
    expect(parseDetailTab("tools")).toBe("plugins");
    expect(parseDetailTab("nope")).toBe("identity");
    expect(parseDetailTab(undefined)).toBe("identity");
  });

  it("offers a facilitator none of the tabs the kernel refuses", () => {
    expect(tabsFor(true)).toBe(FACILITATOR_TABS);
    for (const refused of ["plugins", "peers", "memory", "work"]) {
      expect(FACILITATOR_TABS).not.toContain(refused);
    }
    expect(STANDARD_TABS).not.toContain("engine");
    expect(STANDARD_TABS).not.toContain("moderation");
  });

  it("lands a deep link to a missing tab on the first one", () => {
    expect(resolveTab("plugins", FACILITATOR_TABS)).toBe("identity");
    expect(resolveTab("engine", FACILITATOR_TABS)).toBe("engine");
    expect(resolveTab("engine", STANDARD_TABS)).toBe("identity");
  });

  it("places every standard tab in exactly one group", () => {
    const grouped = TAB_GROUPS.flatMap((group) => [...group.tabs]);
    expect([...grouped].sort()).toEqual([...STANDARD_TABS].sort());
    expect(groupOf("teams").id).toBe("reach");
    expect(groupOf("memory").id).toBe("advanced");
  });
});
