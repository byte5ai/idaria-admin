import { describe, expect, it } from "vitest";

import { changedElsewhere, profilePatch } from "./profile-patch";

const loaded = { display_name: "Ada", status: "active" } as const;

describe("profilePatch", () => {
  it("sends only the display name when only it changed", () => {
    expect(
      profilePatch(loaded, { displayName: "Ada L.", active: true }),
    ).toEqual({ display_name: "Ada L." });
  });

  it("sends only the status when only the switch moved", () => {
    expect(profilePatch(loaded, { displayName: "Ada", active: false })).toEqual(
      {
        status: "disabled",
      },
    );
  });

  it("sends nothing for an untouched form or a switch moved back", () => {
    expect(
      profilePatch(loaded, { displayName: " Ada ", active: true }),
    ).toEqual({});
  });

  it("sends both when both changed", () => {
    expect(
      profilePatch(
        { display_name: "Ada", status: "disabled" },
        { displayName: "", active: true },
      ),
    ).toEqual({ display_name: "", status: "active" });
  });
});

describe("changedElsewhere", () => {
  it("notices a status another admin changed while only the name was saved", () => {
    expect(
      changedElsewhere(
        loaded,
        { display_name: "Ada L." },
        { display_name: "Ada L.", status: "disabled" },
      ),
    ).toBe(true);
  });

  it("notices a name another admin changed while only the status was saved", () => {
    expect(
      changedElsewhere(
        loaded,
        { status: "disabled" },
        { display_name: "Grace", status: "disabled" },
      ),
    ).toBe(true);
  });

  it("stays quiet when the answer matches what was sent and loaded", () => {
    expect(
      changedElsewhere(
        loaded,
        { display_name: "Ada L." },
        { display_name: "Ada L.", status: "active" },
      ),
    ).toBe(false);
    expect(changedElsewhere(loaded, {}, loaded)).toBe(false);
  });
});
