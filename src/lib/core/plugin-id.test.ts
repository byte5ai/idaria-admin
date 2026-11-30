import { describe, expect, it } from "vitest";

import {
  decodePluginIdSegment,
  isValidPluginId,
  PLUGIN_ID_MAX_LENGTH,
  pluginUiEntryPath,
} from "./plugin-id";

/**
 * Epic #470 C8b — the plugin-id gate on the plugin-UI host page.
 *
 * The gate shipped with a comment claiming it mirrored `manifestLoader`, and a
 * pattern that did not: no optional `@scope/`, no `@` or `/` in the character
 * class. Every idaria plugin id is scoped, so `/plugin-ui/@idaria/example-ui`
 * called `notFound()` on the only id that package can have — a 404 on the one
 * route the nav entry points at. The comment was the whole enforcement, and a
 * comment cannot fail. The pins against the middleware sources live in
 * idaria-core; this repo keeps the pure gate tests.
 */

describe("isValidPluginId", () => {
  it("accepts the scoped ids every idaria plugin actually uses", () => {
    // The regression this whole change exists for.
    expect(isValidPluginId("@idaria/example-ui")).toBe(true);
    expect(isValidPluginId("@idaria/channel-teams")).toBe(true);
    expect(isValidPluginId("@idaria/integration-odoo")).toBe(true);
  });

  it("still accepts the unscoped and reverse-FQDN forms", () => {
    expect(isValidPluginId("proof-plugin")).toBe(true);
    expect(isValidPluginId("de.byte5.agent.foo")).toBe(true);
    expect(isValidPluginId("a")).toBe(true);
  });

  it("rejects the shapes that would make an id unsafe as a path segment", () => {
    // Traversal is structurally unreachable rather than filtered: a segment
    // may not begin with `.`, so neither `.` nor `..` can be one.
    expect(isValidPluginId("..")).toBe(false);
    expect(isValidPluginId(".")).toBe(false);
    expect(isValidPluginId("@idaria/..")).toBe(false);
    expect(isValidPluginId("@../example-ui")).toBe(false);
    expect(isValidPluginId("../../etc/passwd")).toBe(false);
    expect(isValidPluginId("@idaria/example/ui")).toBe(false);
    expect(isValidPluginId("/etc/passwd")).toBe(false);
    expect(isValidPluginId("plugin\0")).toBe(false);
  });

  it("rejects the charset the middleware rejects", () => {
    expect(isValidPluginId("@Idaria/example-ui")).toBe(false);
    expect(isValidPluginId("@idaria/Dev-Platform")).toBe(false);
    expect(isValidPluginId("idaria/example-ui")).toBe(false);
    expect(isValidPluginId("@idaria")).toBe(false);
    expect(isValidPluginId("")).toBe(false);
    expect(isValidPluginId("-leading-dash")).toBe(false);
  });

  it("enforces npm’s 214-character cap, scope included", () => {
    const scope = "@idaria/";
    expect(
      isValidPluginId(scope + "a".repeat(PLUGIN_ID_MAX_LENGTH - scope.length)),
    ).toBe(true);
    expect(
      isValidPluginId(
        scope + "a".repeat(PLUGIN_ID_MAX_LENGTH - scope.length + 1),
      ),
    ).toBe(false);
  });

  it("rejects the still-encoded segment — it is not an id", () => {
    // Next 16 hands the route the ENCODED segment (#1399); the raw value must
    // go through `decodePluginIdSegment`, never straight into the gate.
    expect(isValidPluginId("%40idaria%2Fexample-ui")).toBe(false);
  });
});

describe("decodePluginIdSegment — the host route param (#1399)", () => {
  it("decodes the percent-encoded segment Next 16 passes to the page", () => {
    expect(decodePluginIdSegment("%40idaria%2Fexample-ui")).toBe(
      "@idaria/example-ui",
    );
    expect(decodePluginIdSegment("%40idaria%2Fdev-platform")).toBe(
      "@idaria/dev-platform",
    );
  });

  it("accepts a segment that already arrived decoded", () => {
    expect(decodePluginIdSegment("@idaria/example-ui")).toBe(
      "@idaria/example-ui",
    );
    expect(decodePluginIdSegment("some-plugin")).toBe("some-plugin");
  });

  it("returns null for broken percent-encoding instead of throwing", () => {
    expect(decodePluginIdSegment("%E0%A4%A")).toBeNull();
    expect(decodePluginIdSegment("%40idaria%2")).toBeNull();
  });

  it("gates the DECODED value, so encoded traversal is rejected", () => {
    expect(decodePluginIdSegment("%2e%2e")).toBeNull();
    expect(decodePluginIdSegment("%40idaria%2F..")).toBeNull();
    expect(decodePluginIdSegment("%40idaria%2F%2e%2e")).toBeNull();
    expect(decodePluginIdSegment("%2Fetc%2Fpasswd")).toBeNull();
    expect(decodePluginIdSegment("plugin%00")).toBeNull();
  });

  it("rejects a doubly-encoded id rather than decoding twice", () => {
    // `%2540idaria…` decodes once to `%40idaria…`, which is not an id.
    expect(decodePluginIdSegment("%2540idaria%252Fexample-ui")).toBeNull();
  });
});

describe("pluginUiEntryPath (#1454)", () => {
  /**
   * The one path the iframe `src` and the host page's bundle probe both build
   * from. Literal expectations on purpose: recomputing them with
   * `encodeURIComponent` here would agree with any encoding the helper chose,
   * including the broken one that 404'd every scoped plugin (#1399).
   */
  it("keeps a scoped id in one path segment", () => {
    expect(pluginUiEntryPath("@idaria/example-ui")).toBe(
      "/p/%40idaria%2Fexample-ui/ui/index.html",
    );
  });

  it("leaves an unscoped id alone", () => {
    expect(pluginUiEntryPath("some-plugin")).toBe(
      "/p/some-plugin/ui/index.html",
    );
  });

  it("is same-origin relative, never scheme-relative", () => {
    // `//evil.example/...` as an iframe src would leave the origin; the leading
    // single slash is load-bearing (see PluginUiFrame.test.tsx).
    expect(pluginUiEntryPath("some-plugin").startsWith("/p/")).toBe(true);
  });
});
