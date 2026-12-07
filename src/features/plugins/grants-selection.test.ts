import { describe, expect, it } from "vitest";

import type { PluginGrantsView, PluginTlsTrustView } from "@/lib/core/api";

import { grantsPayload, grantsSelectionOf } from "./grants-selection";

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
      paths: [],
      tls: [{ host: "a.test", ca_pem: "pem-a.test" }],
    });
    expect(removed.tls_trust).toEqual([
      { host: "a.test", ca_pem: "pem-a.test" },
    ]);
    const replaced = grantsPayload(v, {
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
      grantsPayload(v, { sql: true, paths: ["/p/a", "/p/old"], tls: [] }),
    ).toEqual({ sql: true, public_paths: ["/p/a"] });
  });
});
