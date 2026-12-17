import { describe, expect, it } from "vitest";

import { audienceGap, audienceMode, withMode } from "./audience";

const NOBODY = { everyone: false, channels: null, principals: [] };
const HR = { ...NOBODY, principals: ["group:hr"] };

describe("audience", () => {
  it("reads one answer from what is stored", () => {
    expect(audienceMode(NOBODY)).toBe("nobody");
    expect(audienceMode(HR)).toBe("some");
    expect(audienceMode({ ...HR, everyone: true })).toBe("everyone");
  });

  it("stores people only for the answer that names them", () => {
    expect(withMode(HR, "everyone", ["group:hr"])).toEqual({
      everyone: true,
      channels: null,
      principals: [],
    });
    expect(withMode(NOBODY, "some", ["group:hr"])).toEqual(HR);
  });

  it("names what is missing, and nothing when nobody was chosen", () => {
    expect(audienceGap(NOBODY, "nobody")).toBeNull();
    expect(audienceGap(NOBODY, "some")).toBe("people");
    expect(audienceGap({ ...HR, channels: [] }, "some")).toBe("channels");
    expect(audienceGap(HR, "some")).toBeNull();
  });
});
