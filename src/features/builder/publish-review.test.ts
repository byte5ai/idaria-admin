import { describe, expect, it } from "vitest";

import type { BuilderInstallManifest } from "@/lib/core/builder-types";

import {
  blocksPublish,
  bumpPatch,
  downgradeConfirmation,
  flattenManifest,
  isReviewStale,
  manifestRows,
  type PublishFailure,
  reviewOptions,
  sameReview,
} from "./publish-review";

const FINGERPRINT = "a".repeat(64);

function review(
  overrides: Partial<BuilderInstallManifest> = {},
): BuilderInstallManifest {
  return {
    pluginId: "de.byte5.demo",
    version: "1.2.0",
    fingerprint: FINGERPRINT,
    manifest: { identity: { id: "de.byte5.demo", version: "1.2.0" } },
    generatedFeatures: { external_reads: [], ui_routes: [] },
    installedVersion: null,
    installedManifest: null,
    installedManifestFingerprint: null,
    ...overrides,
  };
}

const failure = (overrides: Partial<PublishFailure>): PublishFailure => ({
  reason: "conflict",
  code: "x",
  message: "m",
  ...overrides,
});

describe("flattenManifest", () => {
  it("flattens objects and lists of objects, keeps scalar lists whole", () => {
    const flat = flattenManifest({
      identity: { id: "p", version: "1.0.0" },
      tools: [{ id: "a" }, { id: "b" }],
      network: { outbound: ["x.example", "y.example"] },
      empty: {},
    });
    expect(Object.fromEntries(flat)).toEqual({
      "identity.id": "p",
      "identity.version": "1.0.0",
      "tools[a].id": "a",
      "tools[b].id": "b",
      "network.outbound": '["x.example","y.example"]',
      empty: "{}",
    });
  });
});

describe("sameReview", () => {
  it("binds confirmation to the draft and the installed baseline", () => {
    expect(sameReview(review(), review())).toBe(true);
    for (const change of [
      { fingerprint: "b" },
      { installedVersion: "1.1.0" },
      { installedManifestFingerprint: "c" },
    ]) {
      expect(sameReview(review(), review(change))).toBe(false);
    }
  });
});

describe("manifestRows", () => {
  it("keeps inserted, reordered and changed capabilities distinct", () => {
    const read = { id: "list", side_effects: "read" };
    const write = { id: "book", side_effects: "write" };
    const rows = manifestRows(
      review({
        installedManifest: {
          capabilities: [read, write],
          setup: { fields: [{ key: "a" }, { key: "b" }] },
        },
        manifest: {
          capabilities: [
            { id: "new" },
            write,
            { ...read, side_effects: "write" },
          ],
          setup: { fields: [{ key: "b" }, { key: "a" }] },
        },
      }),
    );
    expect(rows.filter((row) => row.change)).toEqual([
      {
        path: "capabilities[list].side_effects",
        previous: "read",
        next: "write",
        change: "changed",
      },
      { path: "capabilities[new].id", next: "new", change: "added" },
    ]);
  });

  it("preserves every entry when identifiers are missing or duplicated", () => {
    const flat = flattenManifest({
      entries: [
        { id: "x", value: 1 },
        { id: "x", value: 2 },
      ],
      mixed: [{ id: "x" }, { key: "x" }],
    });
    expect(flat.get("entries[0].value")).toBe("1");
    expect(flat.get("entries[1].value")).toBe("2");
    expect(flat.get("mixed[0].id")).toBe("x");
    expect(flat.get("mixed[1].key")).toBe("x");
  });

  it("lists the draft manifest without changes when nothing is installed", () => {
    expect(manifestRows(review())).toEqual([
      { path: "identity.id", next: "de.byte5.demo" },
      { path: "identity.version", next: "1.2.0" },
    ]);
  });

  it("marks added, removed and changed paths against the installed version", () => {
    const rows = manifestRows(
      review({
        manifest: { identity: { id: "p", version: "1.2.0" }, extra: "new" },
        installedVersion: "1.1.0",
        installedManifest: {
          identity: { id: "p", version: "1.1.0" },
          gone: "old",
        },
      }),
    );
    expect(rows).toEqual([
      { path: "extra", next: "new", change: "added" },
      { path: "gone", previous: "old", change: "removed" },
      { path: "identity.id", next: "p" },
      {
        path: "identity.version",
        next: "1.2.0",
        previous: "1.1.0",
        change: "changed",
      },
    ]);
  });
});

describe("reviewOptions", () => {
  it("sends the reviewed fingerprints", () => {
    expect(
      reviewOptions(
        review({
          installedVersion: "1.0.0",
          installedManifestFingerprint: "b".repeat(64),
        }),
      ),
    ).toEqual({
      review: {
        fingerprint: FINGERPRINT,
        installed: { version: "1.0.0", manifestFingerprint: "b".repeat(64) },
      },
    });
  });

  it("adds the downgrade confirmation only when given", () => {
    const confirmation = {
      pluginId: "p",
      fromVersion: "2.0.0",
      toVersion: "1.2.0",
    };
    expect(reviewOptions(review(), confirmation)).toMatchObject({
      allowDowngrade: true,
      downgradeConfirmation: confirmation,
    });
  });
});

describe("bumpPatch", () => {
  it("bumps the patch and drops a prerelease", () => {
    expect(bumpPatch("0.1.0")).toBe("0.1.1");
    expect(bumpPatch("1.2.3-alpha.4")).toBe("1.2.4");
    expect(bumpPatch("whatever")).toBeNull();
  });
});

describe("failure rules", () => {
  it("recognises a stale review from builder and package", () => {
    expect(
      isReviewStale(failure({ code: "builder.install_review_stale" })),
    ).toBe(true);
    expect(
      isReviewStale(failure({ code: "package.install_review_stale" })),
    ).toBe(true);
    expect(isReviewStale(failure({ code: "package.duplicate_version" }))).toBe(
      false,
    );
  });

  it("offers a downgrade only for the reviewed version", () => {
    const blocked = failure({
      code: "package.downgrade_blocked",
      params: { pluginId: "p", fromVersion: "2.0.0", toVersion: "1.2.0" },
    });
    expect(downgradeConfirmation(blocked, "1.2.0")).toEqual({
      pluginId: "p",
      fromVersion: "2.0.0",
      toVersion: "1.2.0",
    });
    expect(downgradeConfirmation(blocked, "1.3.0")).toBeUndefined();
    expect(
      downgradeConfirmation(
        failure({ code: "package.downgrade_blocked" }),
        "1.2.0",
      ),
    ).toBeUndefined();
  });

  it("blocks a blind retry after activation failure or a refused downgrade", () => {
    expect(blocksPublish(failure({ reason: "activation_failed" }))).toBe(true);
    expect(blocksPublish(failure({ code: "package.downgrade_blocked" }))).toBe(
      true,
    );
    expect(blocksPublish(failure({ code: "package.duplicate_version" }))).toBe(
      false,
    );
  });
});
