import type { useTranslations } from "next-intl";

import {
  type AdminPasswordPolicy,
  type AdminPasswordPolicyResponse,
  type AdminUser,
  ApiError,
  getAdminPasswordPolicy,
  type PasswordLimits,
} from "@/lib/core/api";

type Translate = ReturnType<typeof useTranslations>;

/** The local password policy as the UI uses it (ADR 0396). */
export interface PasswordPolicy extends PasswordLimits {
  /** `null` when the kernel did not say (the public endpoint, older kernels). */
  mode: AdminPasswordPolicy["mode"] | null;
  modeSource: AdminPasswordPolicy["mode_source"] | null;
}

/**
 * The only fallback for a kernel without ADR 0396. The UI container can be
 * updated on its own, so it may talk to a kernel that publishes no policy
 * (no `password_policy` on `/auth/providers`, 404 on the admin endpoint).
 * Such a kernel enforced 8 to 1024 characters. Without a mode no relaxed
 * warning is shown.
 */
const LEGACY_PASSWORD_POLICY: PasswordPolicy = {
  min_length: 8,
  max_length: 1024,
  mode: null,
  modeSource: null,
};

function isLength(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

/**
 * Reads a policy from a kernel answer. No policy at all is an older kernel
 * and gets the legacy limits. A policy that is there and unusable (lengths
 * missing, not numbers, minimum above maximum) is `undefined`: the forms then
 * show no number and check nothing, and the kernel's refusal carries the real
 * limits. It must not turn into "8 characters, no warning".
 */
export function resolvePasswordPolicy(
  source: Partial<AdminPasswordPolicy> | null | undefined,
): PasswordPolicy | undefined {
  if (source === null || source === undefined) return LEGACY_PASSWORD_POLICY;
  if (
    !isLength(source.min_length) ||
    !isLength(source.max_length) ||
    source.min_length > source.max_length
  ) {
    return undefined;
  }
  const mode =
    source.mode === "strict" || source.mode === "relaxed" ? source.mode : null;
  const modeSource =
    source.mode_source === "setting" || source.mode_source === "node_env"
      ? source.mode_source
      : null;
  return {
    min_length: source.min_length,
    max_length: source.max_length,
    mode,
    modeSource,
  };
}

/** `GET /admin/auth/password-policy`; a 404 is an older kernel, not a fault. */
export async function loadAdminPasswordPolicy(
  load: typeof getAdminPasswordPolicy = getAdminPasswordPolicy,
): Promise<PasswordPolicy | undefined> {
  return load()
    .then((response: Partial<AdminPasswordPolicyResponse> | null) =>
      // This endpoint exists only on a kernel that has a policy: an answer
      // without one is unusable, not "older".
      response?.password_policy
        ? resolvePasswordPolicy(response.password_policy)
        : undefined,
    )
    .catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 404) {
        return resolvePasswordPolicy(undefined);
      }
      throw error;
    });
}

/**
 * The kernel's counting units: the minimum counts code points after NFC, or
 * as typed where that is fewer (NFC splits a few characters in two, and
 * normalising must not make a password count as longer); the maximum counts
 * UTF-16 code units.
 */
export function passwordLength(password: string): {
  codePoints: number;
  codeUnits: number;
} {
  return {
    codePoints: Math.min(
      [...password].length,
      [...password.normalize("NFC")].length,
    ),
    codeUnits: password.length,
  };
}

export type PasswordReason =
  "too_short" | "too_long" | "common" | "contains_identifier";

/** Client-side pre-check of the length only; the kernel checks the rest. */
export function passwordLengthProblem(
  password: string,
  limits: PasswordLimits,
): PasswordReason | null {
  // The maximum first, as the kernel does: nothing normalises a pasted
  // megabyte on every keystroke.
  if (password.length > limits.max_length) return "too_long";
  if (passwordLength(password).codePoints < limits.min_length) {
    return "too_short";
  }
  return null;
}

const REASON_BY_CODE: Readonly<Record<string, PasswordReason>> = {
  "auth.setup_password_too_short": "too_short",
  "auth.setup_password_too_long": "too_long",
  "auth.setup_password_common": "common",
  "auth.setup_password_contains_identifier": "contains_identifier",
  "admin_users.password_too_short": "too_short",
  "admin_users.password_too_long": "too_long",
  "admin_users.password_common": "common",
  "admin_users.password_contains_identifier": "contains_identifier",
};

export interface PasswordRejection {
  reason: PasswordReason;
  /** From the error body when the kernel sent them, else the known policy. */
  limits: PasswordLimits;
}

function bodyLength(body: string, field: keyof PasswordLimits): number | null {
  try {
    const value = (JSON.parse(body) as Record<string, unknown> | null)?.[field];
    return isLength(value) ? value : null;
  } catch {
    return null;
  }
}

/** A kernel refusal of the password, or `null` for any other error. */
export function passwordRejectionOf(
  error: unknown,
  policy: PasswordLimits | undefined,
): PasswordRejection | null {
  if (!(error instanceof ApiError) || error.code === null) return null;
  // `hasOwn`: the code comes from the kernel, and "constructor" is a key of
  // every object.
  if (!Object.hasOwn(REASON_BY_CODE, error.code)) return null;
  const reason = REASON_BY_CODE[error.code];
  if (reason === undefined) return null;
  const known = policy ?? LEGACY_PASSWORD_POLICY;
  return {
    reason,
    limits: {
      min_length: bodyLength(error.body, "min_length") ?? known.min_length,
      max_length: bodyLength(error.body, "max_length") ?? known.max_length,
    },
  };
}

/** The message for a reason; `t` is scoped to the `global` namespace. */
export function passwordReasonText(
  reason: PasswordReason,
  limits: PasswordLimits,
  t: Translate,
): string {
  return t(`password_policy.reason.${reason}`, {
    min: limits.min_length,
    max: limits.max_length,
  });
}

/**
 * The pre-check as a message, or `null` when the length fits. Without a known
 * policy nothing is pre-checked: the kernel refuses with the real limits.
 */
export function passwordLengthText(
  password: string,
  policy: PasswordLimits | undefined,
  t: Translate,
): string | null {
  if (!policy) return null;
  const reason = passwordLengthProblem(password, policy);
  return reason ? passwordReasonText(reason, policy, t) : null;
}

/** The hint under a password field; `t` is scoped to `global`. */
export function passwordHintText(
  policy: PasswordPolicy | undefined,
  t: Translate,
): string | null {
  if (!policy) return null;
  const length = t("password_policy.hint.length", {
    min: policy.min_length,
    max: policy.max_length,
  });
  return policy.mode === "strict"
    ? `${length} ${t("password_policy.hint.strict")}`
    : length;
}

/** The "below policy" mark: only local accounts carry it. */
export function belowPolicySince(
  user: Pick<AdminUser, "provider" | "password_below_policy_since">,
): string | null {
  if (user.provider !== "local") return null;
  const since = user.password_below_policy_since;
  return typeof since === "string" && since.length > 0 ? since : null;
}
