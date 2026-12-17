import { describe, expect, it } from "vitest";

import {
  deriveCapabilities,
  hasCapability,
  parseCapabilities,
} from "./operator-capabilities";

const ALL_FALSE = {
  teamsChannel: false,
  teamsProvisioner: false,
  teamsSignIn: false,
  entraDirectory: false,
  entraSignIn: false,
};

describe("parseCapabilities", () => {
  it("reads the five flags", () => {
    expect(
      parseCapabilities({ capabilities: { ...ALL_FALSE, teamsChannel: true } }),
    ).toEqual({ ...ALL_FALSE, teamsChannel: true });
  });

  it("drops unknown extra keys", () => {
    expect(
      parseCapabilities({ capabilities: { ...ALL_FALSE, slackChannel: true } }),
    ).toEqual(ALL_FALSE);
  });

  it.each([
    null,
    "x",
    {},
    { capabilities: null },
    { capabilities: { ...ALL_FALSE, entraSignIn: "yes" } },
    { capabilities: { teamsChannel: false } },
  ])("treats %j as not known", (payload) => {
    expect(parseCapabilities(payload)).toBeNull();
  });
});

describe("hasCapability", () => {
  it("fails open while the summary is not known", () => {
    expect(hasCapability(null, "entraDirectory")).toBe(true);
  });

  it("follows the flag once known", () => {
    expect(hasCapability(ALL_FALSE, "entraDirectory")).toBe(false);
    expect(
      hasCapability({ ...ALL_FALSE, entraDirectory: true }, "entraDirectory"),
    ).toBe(true);
  });
});

describe("deriveCapabilities (kernel without the summary)", () => {
  const LOCAL = { providers: [{ id: "local" }] };

  it("reports nothing without the plugins", () => {
    expect(
      deriveCapabilities(
        {
          items: [
            { id: "@idaria/channel-teams", install_state: "available" },
            { id: "@idaria/channel-api", install_state: "installed" },
          ],
        },
        LOCAL,
      ),
    ).toEqual(ALL_FALSE);
  });

  it("follows the installed plugins and the sign-in providers", () => {
    expect(
      deriveCapabilities(
        {
          items: [
            { id: "@idaria/channel-teams", install_state: "update-available" },
          ],
        },
        { providers: [{ id: "entra" }] },
      ),
    ).toEqual({
      ...ALL_FALSE,
      teamsChannel: true,
      entraDirectory: true,
      entraSignIn: true,
    });
    expect(
      deriveCapabilities(
        {
          items: [
            {
              id: "@idaria/integration-microsoft365",
              install_state: "installed",
            },
          ],
        },
        LOCAL,
      ),
    ).toEqual({ ...ALL_FALSE, teamsProvisioner: true, teamsSignIn: true });
  });

  it("stays not known when a list is missing", () => {
    expect(deriveCapabilities(null, LOCAL)).toBeNull();
    expect(deriveCapabilities({ items: [] }, null)).toBeNull();
  });
});
