import { describe, expect, it } from "vitest";

import {
  ApiError,
  type PluginGrantsView,
  type PluginTlsTrustView,
} from "@/lib/core/api";

import {
  grantsPayload,
  type GrantsSelection,
  grantsSelectionOf,
  installGrantsPayload,
  isEmptyGrantsPayload,
  isGrantsRevisionConflict,
  isRevisionReadable,
  saveGate,
  toggled,
  withExpectedRevision,
} from "./grants-selection";

const NO_CAPABILITIES = {
  capabilities: [],
  capabilitiesTouched: false,
  directMessages: null,
};

const trust = (host: string, applies = true): PluginTlsTrustView => ({
  host,
  ca_pem: `pem-${host}`,
  certificates: [],
  granted_by: "admin",
  granted_at: "2026-12-07T10:00:00Z",
  applies,
});

const view = (
  overrides: {
    declared?: Partial<PluginGrantsView["declared"]>;
    granted?: Partial<PluginGrantsView["granted"]>;
    orphaned_public_paths?: string[];
    orphaned_kernel_capabilities?: string[];
  } = {},
): PluginGrantsView => ({
  id: "p",
  declared: {
    sql: null,
    public_paths: [],
    optional_requires: [],
    ...overrides.declared,
  },
  granted: {
    sql: false,
    sql_ledger: null,
    public_paths: [],
    ...overrides.granted,
  },
  state: "active",
  missing: [],
  orphaned_public_paths: overrides.orphaned_public_paths ?? [],
  ...(overrides.orphaned_kernel_capabilities
    ? { orphaned_kernel_capabilities: overrides.orphaned_kernel_capabilities }
    : {}),
  last_activation_error: null,
  last_activation_error_at: null,
});

describe("grantsSelectionOf", () => {
  it("starts TLS trust from the entries that still apply", () => {
    const selection = grantsSelectionOf(
      view({
        declared: { network_hosts: ["a.test"] },
        granted: { tls_trust: [trust("a.test"), trust("gone.test", false)] },
      }),
    );
    expect(selection.tls).toEqual([{ host: "a.test", ca_pem: "pem-a.test" }]);
  });

  it("is empty for an older kernel without the fields", () => {
    expect(grantsSelectionOf(view()).tls).toEqual([]);
  });
});

describe("grantsPayload", () => {
  it("sends no tls_trust to an older kernel", () => {
    const v = view({ declared: { public_paths: ["/p/x"] } });
    expect(grantsPayload(v, grantsSelectionOf(v))).toEqual({
      public_paths: [],
    });
  });

  it("sends the complete TLS set for a plugin with network hosts only", () => {
    const v = view({ declared: { network_hosts: ["*.intern"] } });
    const payload = grantsPayload(v, {
      ...NO_CAPABILITIES,
      paths: [],
      tls: [{ host: "odoo.intern", ca_pem: "pem" }],
    });
    expect(payload).toEqual({
      tls_trust: [{ host: "odoo.intern", ca_pem: "pem" }],
    });
  });

  it("drops an entry that no longer applies by leaving it out", () => {
    const v = view({
      declared: { network_hosts: ["a.test"] },
      granted: { tls_trust: [trust("a.test"), trust("gone.test", false)] },
    });
    expect(grantsPayload(v, grantsSelectionOf(v)).tls_trust).toEqual([
      { host: "a.test", ca_pem: "pem-a.test" },
    ]);
  });

  it("sends an empty set when only stale trust is left", () => {
    const v = view({ granted: { tls_trust: [trust("gone.test", false)] } });
    expect(grantsPayload(v, grantsSelectionOf(v))).toEqual({ tls_trust: [] });
  });

  it("leaves an unchanged TLS set out of a public path save", () => {
    const v = view({
      declared: { public_paths: ["/p/a"], network_hosts: ["a.test"] },
      granted: { tls_trust: [trust("a.test")] },
    });
    const payload = grantsPayload(v, {
      ...grantsSelectionOf(v),
      paths: ["/p/a"],
    });
    expect(payload).toEqual({ public_paths: ["/p/a"] });
  });

  it("sends the TLS set when an entry was removed or replaced", () => {
    const v = view({
      declared: { public_paths: ["/p/a"], network_hosts: ["a.test", "b.test"] },
      granted: { tls_trust: [trust("a.test"), trust("b.test")] },
    });
    const removed = grantsPayload(v, {
      ...NO_CAPABILITIES,
      paths: [],
      tls: [{ host: "a.test", ca_pem: "pem-a.test" }],
    });
    expect(removed.tls_trust).toEqual([
      { host: "a.test", ca_pem: "pem-a.test" },
    ]);
    const replaced = grantsPayload(v, {
      ...NO_CAPABILITIES,
      paths: [],
      tls: [
        { host: "a.test", ca_pem: "new" },
        { host: "b.test", ca_pem: "pem-b.test" },
      ],
    });
    expect(replaced.tls_trust).toHaveLength(2);
  });

  it("treats a host spelled in another case as unchanged", () => {
    const v = view({
      declared: { public_paths: ["/p/a"], network_hosts: ["fd00::1"] },
      granted: { tls_trust: [trust("fd00::1")] },
    });
    const payload = grantsPayload(v, {
      ...NO_CAPABILITIES,
      paths: [],
      tls: [{ host: "FD00::1", ca_pem: "pem-fd00::1" }],
    });
    expect(payload).not.toHaveProperty("tls_trust");
  });

  it("keeps the sql and public path rules", () => {
    const v = view({
      declared: {
        sql: { ledger: "l" } as PluginGrantsView["declared"]["sql"],
        public_paths: ["/p/a"],
      },
      orphaned_public_paths: ["/p/old"],
    });
    expect(
      grantsPayload(v, {
        ...NO_CAPABILITIES,
        sql: true,
        paths: ["/p/a", "/p/old"],
        tls: [],
      }),
    ).toEqual({ sql: true, public_paths: ["/p/a"] });
  });
});

describe("kernel capabilities in the pane (ADR-0407)", () => {
  const sandbox = view({
    declared: { kernel_capabilities: ["kernel:sandbox"] },
    granted: { kernel_capabilities: ["kernel:sandbox"] },
  });
  const touched = (capabilities: string[]): GrantsSelection => ({
    paths: [],
    tls: [],
    capabilities,
    capabilitiesTouched: true,
    directMessages: null,
  });

  it("starts from what is granted, untouched", () => {
    expect(grantsSelectionOf(sandbox)).toMatchObject({
      capabilities: ["kernel:sandbox"],
      capabilitiesTouched: false,
      directMessages: null,
    });
  });

  it("leaves them alone when no switch changed, so a stale pane re-grants nothing", () => {
    const payload = grantsPayload(sandbox, grantsSelectionOf(sandbox));
    expect(payload).toEqual({});
    expect(isEmptyGrantsPayload(payload)).toBe(true);
  });

  it("sends the complete set once a switch changed, so an unticked one is revoked", () => {
    expect(grantsPayload(sandbox, touched([]))).toEqual({
      kernel_capabilities: [],
    });
  });

  it("drops an orphan the plugin no longer declares", () => {
    const orphaned = view({
      orphaned_kernel_capabilities: ["kernel:sandbox"],
    });
    expect(
      grantsPayload(orphaned, {
        ...grantsSelectionOf(orphaned),
        capabilities: ["kernel:sandbox"],
      }),
    ).toEqual({ kernel_capabilities: [] });
  });

  it("does not drag an unchanged TLS set into a capability change", () => {
    const v = view({
      declared: {
        kernel_capabilities: ["kernel:sandbox"],
        network_hosts: ["a.test"],
      },
      granted: { tls_trust: [trust("a.test")] },
    });
    expect(
      grantsPayload(v, {
        ...grantsSelectionOf(v),
        capabilities: ["kernel:sandbox"],
        capabilitiesTouched: true,
        directMessages: null,
      }),
    ).toEqual({ kernel_capabilities: ["kernel:sandbox"] });
  });
});

describe("installGrantsPayload", () => {
  const sandbox = view({
    declared: { kernel_capabilities: ["kernel:sandbox"] },
  });

  it("answers every declared capability, unticked ones as an empty set", () => {
    expect(
      installGrantsPayload(view(), {
        sql: false,
        paths: [],
        capabilities: ["kernel:sandbox"],
      }),
    ).toEqual({});
    expect(
      installGrantsPayload(sandbox, {
        sql: false,
        paths: [],
        capabilities: [],
      }),
    ).toEqual({ kernel_capabilities: [] });
    expect(
      installGrantsPayload(sandbox, {
        sql: false,
        paths: [],
        capabilities: ["kernel:sandbox"],
      }),
    ).toEqual({ kernel_capabilities: ["kernel:sandbox"] });
  });
});

describe("isEmptyGrantsPayload", () => {
  it("is true only for a body that sets nothing", () => {
    expect(isEmptyGrantsPayload({})).toBe(true);
    expect(isEmptyGrantsPayload({ kernel_capabilities: [] })).toBe(false);
  });
});

describe("toggled", () => {
  it("adds and removes without duplicates", () => {
    expect(toggled(["a"], "a", true)).toEqual(["a"]);
    expect(toggled(["a"], "b", true)).toEqual(["a", "b"]);
    expect(toggled(["a", "b"], "a", false)).toEqual(["b"]);
  });
});

describe("stale grants view (#51)", () => {
  const paths = view({
    declared: { public_paths: ["/a", "/b"] },
    granted: { public_paths: ["/a", "/b"] },
  });

  it("sends the revision of the view the change was made on", () => {
    const loaded = { ...paths, revision: "rev-1" };
    const selection = grantsSelectionOf(loaded);
    expect(
      withExpectedRevision(loaded, grantsPayload(loaded, selection)),
    ).toEqual({ public_paths: ["/a", "/b"], expected_revision: "rev-1" });
  });

  it("does not save a view whose revision the kernel could not read", () => {
    expect(isRevisionReadable({ ...paths, revision: null })).toBe(false);
    expect(isRevisionReadable({ ...paths, revision: "rev-1" })).toBe(true);
    // An older kernel names none: saved unchecked, as before.
    expect(isRevisionReadable(paths)).toBe(true);
  });

  it("sends none when the kernel named none", () => {
    for (const revision of [undefined, ""]) {
      const loaded = { ...paths, revision };
      expect(withExpectedRevision(loaded, { public_paths: ["/a"] })).toEqual({
        public_paths: ["/a"],
      });
    }
  });

  it("knows the kernel's stale-view refusal, nothing else", () => {
    const refusal = (status: number, code: string) =>
      new ApiError(status, "refused", JSON.stringify({ code }));
    expect(
      isGrantsRevisionConflict(
        refusal(409, "runtime.grants_revision_conflict"),
      ),
    ).toBe(true);
    expect(
      isGrantsRevisionConflict(refusal(409, "runtime.invalid_grants")),
    ).toBe(false);
    expect(
      isGrantsRevisionConflict(refusal(503, "runtime.grants_unreadable")),
    ).toBe(false);
    expect(isGrantsRevisionConflict(new Error("x"))).toBe(false);
  });
});

it("can apply an obsolete ledger on its own or alongside paths", () => {
  for (const paths of [[], ["/p/status"]]) {
    const current = view({
      declared: { public_paths: paths },
      granted: { sql_ledger: "old", public_paths: paths },
    });
    const selection = grantsSelectionOf(current);
    expect(saveGate(current, selection)).toEqual({ kind: "save" });
    expect(grantsPayload(current, selection)).toEqual({
      sql: false,
      ...(paths.length ? { public_paths: paths } : {}),
    });
  }
});
