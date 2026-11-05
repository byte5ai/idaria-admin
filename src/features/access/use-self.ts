"use client";

import { type AdminUser, getAuthMe } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

/** The signed-in identity. The server stays the authority on self-protection. */
export function useSelf() {
  const me = useResource(getAuthMe);
  const user = me.data?.user;
  return {
    provider: user?.provider,
    isSelf: (target: Pick<AdminUser, "email" | "provider">) =>
      user !== undefined &&
      user.email.toLowerCase() === target.email.toLowerCase() &&
      user.provider === target.provider,
  };
}
