import { describe, expect, it } from "vitest";

import { allHrefs, gateByCapabilities, mergePluginEntries } from "./nav-model";

const NONE = {
  teamsChannel: false,
  teamsProvisioner: false,
  teamsSignIn: false,
  entraDirectory: false,
  entraSignIn: false,
};

describe("core groups", () => {
  it("keeps teams with the agents and channels with the system", () => {
    const groups = mergePluginEntries([]);
    const hrefs = (key: string) =>
      groups.find((group) => group.key === key)?.items.map((item) => item.href);
    expect(hrefs("agents")).toEqual([
      "/agents/all",
      "/agents/teams",
      "/agents/canvas",
    ]);
    expect(hrefs("system")).toContain("/system/channels");
  });
});

describe("gateByCapabilities (ADR 0398)", () => {
  const groups = mergePluginEntries([]);

  it("hides the Directory on an instance without a directory source", () => {
    const hrefs = allHrefs(gateByCapabilities(groups, NONE));
    expect(hrefs).not.toContain("/access/directory");
    expect(hrefs).toContain("/access/users");
    expect(hrefs).toContain("/access/auth");
  });

  it("shows the Directory when a source exists", () => {
    const hrefs = allHrefs(
      gateByCapabilities(groups, { ...NONE, entraDirectory: true }),
    );
    expect(hrefs).toContain("/access/directory");
  });

  it("shows everything while the capabilities are not known", () => {
    expect(gateByCapabilities(groups, null)).toEqual(groups);
  });

  it("does not let a plugin entry take the hidden core path", () => {
    const merged = mergePluginEntries([
      {
        pluginId: "@acme/dir",
        navId: "dir",
        href: "/access/directory",
        order: 1,
        label: "Directory",
      },
    ]);
    const hrefs = allHrefs(gateByCapabilities(merged, NONE));
    expect(hrefs).not.toContain("/access/directory");
  });
});
