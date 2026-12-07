import type { useTranslations } from "next-intl";
import { describe, expect, it } from "vitest";

import { type AdminPasswordPolicyResponse, ApiError } from "@/lib/core/api";

import {
  belowPolicySince,
  loadAdminPasswordPolicy,
  passwordHintText,
  passwordLength,
  passwordLengthProblem,
  passwordLengthText,
  passwordReasonText,
  passwordRejectionOf,
  resolvePasswordPolicy,
} from "./password-policy";

type Translate = ReturnType<typeof useTranslations>;

/** Echoes key and values, so no test asserts on copy. */
const echoT = ((key: string, values?: Record<string, unknown>) =>
  values ? `${key} ${JSON.stringify(values)}` : key) as unknown as Translate;

const STRICT = { min_length: 15, max_length: 1024 };

function rejection(status: number, body: Record<string, unknown>): ApiError {
  return new ApiError(status, "failed", JSON.stringify(body));
}

describe("passwordLength (ADR 0396 counting units)", () => {
  it("counts a precomposed and a decomposed é as one code point", () => {
    expect(passwordLength("é").codePoints).toBe(1);
    expect(passwordLength("é").codePoints).toBe(1);
  });

  it("counts an emoji 1 towards the minimum and 2 towards the maximum", () => {
    expect(passwordLength("😀")).toEqual({ codePoints: 1, codeUnits: 2 });
  });

  it("never counts more than was typed", () => {
    // U+0958 is excluded from composition: NFC makes two code points of it.
    expect([..."क़".normalize("NFC")].length).toBe(2);
    expect(passwordLength("क़").codePoints).toBe(1);
    expect(passwordLengthProblem("क़".repeat(8), STRICT)).toBe("too_short");
  });
});

describe("passwordRejectionOf with a hostile code", () => {
  it("does not take an inherited object key for a refusal", () => {
    for (const code of ["constructor", "toString", "__proto__"]) {
      expect(passwordRejectionOf(rejection(400, { code }), STRICT)).toBeNull();
    }
  });
});

describe("passwordLengthProblem", () => {
  it("measures the minimum in code points", () => {
    // 8 emoji: 8 code points, 16 code units — still too short for 15.
    expect(passwordLengthProblem("😀".repeat(8), STRICT)).toBe("too_short");
    expect(passwordLengthProblem("😀".repeat(15), STRICT)).toBeNull();
  });

  it("measures the maximum in UTF-16 code units", () => {
    const limits = { min_length: 1, max_length: 10 };
    expect(passwordLengthProblem("😀".repeat(5), limits)).toBeNull();
    expect(passwordLengthProblem("😀".repeat(6), limits)).toBe("too_long");
  });

  it("passes a password inside both limits", () => {
    expect(passwordLengthProblem("a".repeat(15), STRICT)).toBeNull();
  });
});

describe("resolvePasswordPolicy / older kernel fallback", () => {
  it("falls back to 8..1024 without a mode when the field is missing", () => {
    expect(resolvePasswordPolicy(undefined)).toEqual({
      min_length: 8,
      max_length: 1024,
      mode: null,
      modeSource: null,
    });
  });

  it("a policy that is there and unusable is unknown, never the legacy 8", () => {
    // A relaxed kernel whose lengths the UI cannot read must not turn into
    // "8 characters, no warning", and a strict one must not advertise 8.
    expect(
      resolvePasswordPolicy({ min_length: "15" as unknown as number }),
    ).toBeUndefined();
    expect(
      resolvePasswordPolicy({
        mode: "relaxed",
        min_length: "8" as unknown as number,
        max_length: 1024,
      }),
    ).toBeUndefined();
    expect(resolvePasswordPolicy({})).toBeUndefined();
    expect(
      resolvePasswordPolicy({ min_length: 5000, max_length: 1024 }),
    ).toBeUndefined();
  });

  it("takes the public limits without a mode", () => {
    expect(resolvePasswordPolicy(STRICT)).toEqual({
      ...STRICT,
      mode: null,
      modeSource: null,
    });
  });

  it("takes the admin policy with its mode", () => {
    expect(
      resolvePasswordPolicy({
        mode: "relaxed",
        mode_source: "node_env",
        min_length: 8,
        max_length: 1024,
      }),
    ).toEqual({
      mode: "relaxed",
      modeSource: "node_env",
      min_length: 8,
      max_length: 1024,
    });
  });
});

describe("loadAdminPasswordPolicy", () => {
  it("treats a 404 as an older kernel: legacy limits, no relaxed warning", async () => {
    const policy = await loadAdminPasswordPolicy(() =>
      Promise.reject(new ApiError(404, "not found")),
    );
    expect(policy).toMatchObject({ min_length: 8, max_length: 1024 });
    expect(policy?.mode).toBeNull();
  });

  it("an answer without a policy is unknown, not an older kernel", async () => {
    const empty = {} as unknown as AdminPasswordPolicyResponse;
    await expect(
      loadAdminPasswordPolicy(() => Promise.resolve(empty)),
    ).resolves.toBeUndefined();
  });

  it("rethrows any other failure", async () => {
    await expect(
      loadAdminPasswordPolicy(() => Promise.reject(new ApiError(500, "boom"))),
    ).rejects.toBeInstanceOf(ApiError);
  });

  it("reads the policy of a current kernel", async () => {
    const policy = await loadAdminPasswordPolicy(() =>
      Promise.resolve({
        password_policy: {
          mode: "strict",
          mode_source: "setting",
          ...STRICT,
        },
      }),
    );
    expect(policy).toEqual({
      mode: "strict",
      modeSource: "setting",
      ...STRICT,
    });
  });
});

describe("passwordRejectionOf", () => {
  const reasons = [
    ["too_short", "too_short"],
    ["too_long", "too_long"],
    ["common", "common"],
    ["contains_identifier", "contains_identifier"],
  ] as const;

  it.each(reasons)("maps admin_users.password_%s", (suffix, reason) => {
    const error = rejection(400, {
      code: `admin_users.password_${suffix}`,
      min_length: 15,
      max_length: 1024,
    });
    expect(passwordRejectionOf(error, undefined)).toEqual({
      reason,
      limits: STRICT,
    });
  });

  it.each(reasons)("maps auth.setup_password_%s", (suffix, reason) => {
    const error = rejection(400, { code: `auth.setup_password_${suffix}` });
    expect(passwordRejectionOf(error, STRICT)?.reason).toBe(reason);
  });

  it("prefers the limits in the error body over the known policy", () => {
    const error = rejection(400, {
      code: "admin_users.password_too_short",
      min_length: 20,
      max_length: 1024,
    });
    expect(passwordRejectionOf(error, STRICT)?.limits.min_length).toBe(20);
  });

  it("uses the known policy, then the legacy limits, without body limits", () => {
    const error = rejection(400, { code: "admin_users.password_too_short" });
    expect(passwordRejectionOf(error, STRICT)?.limits.min_length).toBe(15);
    expect(passwordRejectionOf(error, undefined)?.limits.min_length).toBe(8);
  });

  it("ignores other errors", () => {
    expect(
      passwordRejectionOf(
        rejection(400, { code: "admin_users.email_in_use" }),
        STRICT,
      ),
    ).toBeNull();
    expect(passwordRejectionOf(new Error("x"), STRICT)).toBeNull();
  });
});

describe("messages", () => {
  it("interpolates the real minimum per reason", () => {
    expect(passwordReasonText("too_short", STRICT, echoT)).toBe(
      'password_policy.reason.too_short {"min":15,"max":1024}',
    );
    expect(passwordReasonText("contains_identifier", STRICT, echoT)).toBe(
      'password_policy.reason.contains_identifier {"min":15,"max":1024}',
    );
  });

  it("pre-checks nothing without a known policy", () => {
    expect(passwordLengthText("a", undefined, echoT)).toBeNull();
    expect(passwordLengthText("a", STRICT, echoT)).toContain("too_short");
  });

  it("adds the strict sentence only in strict mode", () => {
    const strict = resolvePasswordPolicy({
      mode: "strict",
      mode_source: "node_env",
      ...STRICT,
    });
    const relaxed = resolvePasswordPolicy({
      mode: "relaxed",
      mode_source: "setting",
      min_length: 8,
      max_length: 1024,
    });
    expect(passwordHintText(strict, echoT)).toContain(
      "password_policy.hint.strict",
    );
    expect(passwordHintText(relaxed, echoT)).not.toContain(
      "password_policy.hint.strict",
    );
    expect(passwordHintText(undefined, echoT)).toBeNull();
  });
});

describe("belowPolicySince (badge condition)", () => {
  const since = "2026-12-01T09:00:00.000Z";

  it("marks a local account with a date", () => {
    expect(
      belowPolicySince({
        provider: "local",
        password_below_policy_since: since,
      }),
    ).toBe(since);
  });

  it("does not mark null, a missing field or a non-local account", () => {
    expect(
      belowPolicySince({
        provider: "local",
        password_below_policy_since: null,
      }),
    ).toBeNull();
    expect(belowPolicySince({ provider: "local" })).toBeNull();
    expect(
      belowPolicySince({
        provider: "entra",
        password_below_policy_since: since,
      }),
    ).toBeNull();
  });
});
