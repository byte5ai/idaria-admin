import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/core/api";

import de from "../../../messages/de/plugins.json";
import en from "../../../messages/en/plugins.json";
import { uploadFailureText, uploadRetry } from "./upload-failure";

describe("ZIP confirmations", () => {
  const downgrade = new ApiError(
    409,
    "refused",
    JSON.stringify({ code: "package.downgrade_blocked" }),
  );
  const update = new ApiError(
    409,
    "refused",
    JSON.stringify({
      code: "package.blueprint_confirmation_required",
      details: {
        reasons: ["adds_kernel_capabilities"],
        kernel_capabilities: ["kernel:sandbox"],
      },
    }),
  );

  it("keeps the first decision for the next retry in either order", () => {
    for (const [first, second] of [
      [downgrade, update],
      [update, downgrade],
    ]) {
      const retry = uploadRetry(first, {})!;
      const both = uploadRetry(second, retry.flags)!;
      expect(both.flags).toEqual({
        allowDowngrade: true,
        confirmBlueprint: true,
      });
      expect(uploadRetry(first, both.flags)).toBeUndefined();
      expect(uploadRetry(second, both.flags)).toBeUndefined();
    }
  });

  it("only requests the decision for this refusal", () => {
    expect(uploadRetry(update, {})).toMatchObject({
      kind: "update",
      flags: { confirmBlueprint: true },
      reasons: ["adds_kernel_capabilities"],
    });
    expect(uploadRetry(downgrade, {})).toEqual({
      kind: "downgrade",
      flags: { allowDowngrade: true },
    });
  });
});

describe.each([
  ["de", de],
  ["en", en],
] as const)("ZIP feedback in %s", (locale, messages) => {
  const translate = createTranslator({ locale, messages });
  const t = (key: string, values?: Record<string, string>) =>
    translate(key as `upload_error.${keyof typeof de.upload_error}`, values);
  it("shows package locations and recovery instructions", () => {
    expect(
      uploadFailureText(
        {
          code: "package.package_json_invalid",
          message: "error (line 5 column 2)",
        },
        t,
      ),
    ).toMatch(/package.json.*5.*2/);
    expect(
      uploadFailureText(
        {
          code: "package.entry_unscannable",
          message: "lifecycle.entry '.hidden/test.js' rejected",
        },
        t,
      ),
    ).toContain(".hidden/test.js");
    expect(
      uploadFailureText(
        {
          code: "package.ui_markup",
          details: { offenders: [{ file: "ui/index.html", line: 4 }] },
        },
        t,
      ),
    ).toContain("ui/index.html:4");
    expect(
      uploadFailureText({ code: "package.ui_arbitrary_tailwind_value" }, t),
    ).toContain("Tailwind");
    expect(
      uploadFailureText({ code: "package.migration_failed" }, t),
    ).toContain("onMigrate");
  });
  it("distinguishes malformed ranges without guessing from a legacy conflict", () => {
    expect(
      uploadFailureText(
        {
          code: "package.compat_core_invalid",
          params: { compat_core: ">=2.0,<3.0" },
        },
        t,
      ),
    ).toContain(">=2.0,<3.0");
    expect(
      uploadFailureText({ code: "package.compat_core_invalid" }, t),
    ).toContain("compat.core");
    expect(
      uploadFailureText({ code: "package.incompatible_core" }, t),
    ).toBeUndefined();
    expect(uploadFailureText({ code: "package.unknown" }, t)).toBeUndefined();
  });
});
