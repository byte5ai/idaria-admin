export const USERS_PATH = "/access/users";
export const AUTH_PATH = "/access/auth";
export const API_KEYS_PATH = "/access/api-keys";
export const AUDIT_PATH = "/access/audit";

export function userHref(id: string): string {
  return `${USERS_PATH}/${encodeURIComponent(id)}`;
}
