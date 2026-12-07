import { describe, expect, it } from "vitest";

import type { PluginTlsTrustView } from "@/lib/core/api";

import {
  hostMatches,
  isNamedHost,
  looksLikeCertificate,
  normalizeTrustHost,
  tlsTrustChanged,
  tlsTrustRows,
  withoutTlsTrust,
  withTlsTrust,
} from "./tls-trust";

const stored = (
  host: string,
  ca_pem = `pem-${host}`,
  applies = true,
): PluginTlsTrustView => ({
  host,
  ca_pem,
  certificates: [],
  granted_by: "admin",
  granted_at: "2026-12-07T10:00:00Z",
  applies,
});

describe("hostMatches", () => {
  it("matches an exact host only exactly", () => {
    expect(hostMatches("odoo.intern", "odoo.intern")).toBe(true);
    expect(hostMatches("odoo.intern", "x.odoo.intern")).toBe(false);
  });

  it("lets a wildcard cover exactly one label", () => {
    expect(hostMatches("*.example.com", "api.example.com")).toBe(true);
    expect(hostMatches("*.example.com", "a.b.example.com")).toBe(false);
    expect(hostMatches("*.example.com", "example.com")).toBe(false);
  });

  it("is used for the whole list", () => {
    expect(isNamedHost(["a.test", "*.b.test"], "x.b.test")).toBe(true);
    expect(isNamedHost(["a.test"], "c.test")).toBe(false);
  });
});

describe("normalizeTrustHost", () => {
  it("lower-cases and trims a host name", () => {
    expect(normalizeTrustHost("  Odoo.Intern ")).toBe("odoo.intern");
  });

  it("accepts IP addresses", () => {
    expect(normalizeTrustHost("10.0.0.5")).toBe("10.0.0.5");
    expect(normalizeTrustHost("[fd00::1]")).toBe("fd00::1");
  });

  it("refuses anything that is not one host", () => {
    expect(normalizeTrustHost("https://odoo.intern")).toBeNull();
    expect(normalizeTrustHost("odoo.intern:8443")).toBeNull();
    expect(normalizeTrustHost("odoo.intern/path")).toBeNull();
    expect(normalizeTrustHost("*.intern")).toBeNull();
    expect(normalizeTrustHost("")).toBeNull();
  });
});

describe("looksLikeCertificate", () => {
  it("wants a certificate block", () => {
    expect(looksLikeCertificate("-----BEGIN CERTIFICATE-----\nAA")).toBe(true);
    expect(looksLikeCertificate("-----BEGIN PRIVATE KEY-----")).toBe(false);
  });
});

describe("withTlsTrust / withoutTlsTrust", () => {
  it("replaces the entry of the same host", () => {
    const next = withTlsTrust([{ host: "a", ca_pem: "1" }], {
      host: "a",
      ca_pem: "2",
    });
    expect(next).toEqual([{ host: "a", ca_pem: "2" }]);
  });

  it("removes by host and leaves the input alone", () => {
    const before = [
      { host: "a", ca_pem: "1" },
      { host: "b", ca_pem: "2" },
    ];
    expect(withoutTlsTrust(before, "a")).toEqual([{ host: "b", ca_pem: "2" }]);
    expect(before).toHaveLength(2);
  });
});

describe("tlsTrustRows", () => {
  it("keeps an unchanged entry", () => {
    const rows = tlsTrustRows([stored("a")], [{ host: "a", ca_pem: "pem-a" }]);
    expect(rows.map((row) => row.kind)).toEqual(["kept"]);
  });

  it("marks a new and a replaced entry as added", () => {
    const rows = tlsTrustRows(
      [stored("a")],
      [
        { host: "a", ca_pem: "other" },
        { host: "b", ca_pem: "pem-b" },
      ],
    );
    expect(rows).toEqual([
      { kind: "added", host: "a", replaces: stored("a") },
      { kind: "added", host: "b", replaces: null },
    ]);
  });

  it("lists a removed entry and one without effect", () => {
    const rows = tlsTrustRows(
      [stored("a"), stored("old", "pem-old", false)],
      [],
    );
    expect(rows.map((row) => [row.kind, row.host])).toEqual([
      ["removed", "a"],
      ["no_effect", "old"],
    ]);
  });
});

describe("tlsTrustChanged", () => {
  it("is false for the stored set and ignores host case", () => {
    expect(
      tlsTrustChanged(
        [stored("Fd00::1")],
        [{ host: "fd00::1", ca_pem: "pem-Fd00::1" }],
      ),
    ).toBe(false);
  });

  it("is true when an entry without effect is dropped", () => {
    expect(tlsTrustChanged([stored("old", "p", false)], [])).toBe(true);
  });

  it("is true for an added entry", () => {
    expect(tlsTrustChanged([], [{ host: "a", ca_pem: "p" }])).toBe(true);
  });
});

describe("withTlsTrust host case", () => {
  it("replaces an entry whose host differs only in case", () => {
    expect(
      withTlsTrust([{ host: "FD00::1", ca_pem: "1" }], {
        host: "fd00::1",
        ca_pem: "2",
      }),
    ).toEqual([{ host: "fd00::1", ca_pem: "2" }]);
  });
});
