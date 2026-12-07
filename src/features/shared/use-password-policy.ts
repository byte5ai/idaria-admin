"use client";

import { useResource } from "@/lib/use-resource";

import {
  loadAdminPasswordPolicy,
  type PasswordPolicy,
} from "./password-policy";

/**
 * The active local password policy for signed-in screens. `undefined` while
 * loading or when the kernel could not answer; an older kernel yields the
 * legacy limits (see `resolvePasswordPolicy`).
 */
export function useAdminPasswordPolicy(): PasswordPolicy | undefined {
  return useResource(() => loadAdminPasswordPolicy(), []).data;
}
