import { describe, expect, it } from "vitest";

import { channelList } from "./availability";

describe("channelList", () => {
  it("splits, trims and drops empty and repeated entries", () => {
    expect(channelList(" teams, web,,teams ")).toEqual(["teams", "web"]);
    expect(channelList("")).toEqual([]);
  });
});
