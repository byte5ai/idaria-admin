import type { ApiKeyPublicView, ApiKeyUsageEntry } from "@/lib/core/api";

export type KeyStatus = "active" | "revoked" | "expired";

/** A revoke is a decision, an expiry only a date: revoked wins. */
export function keyStatusOf(
  key: Pick<ApiKeyPublicView, "revokedAt" | "expiresAt">,
  now: number,
): KeyStatus {
  if (key.revokedAt !== undefined) return "revoked";
  if (key.expiresAt !== undefined && key.expiresAt <= now) return "expired";
  return "active";
}

export const USAGE_TONE: Record<
  ApiKeyUsageEntry["status"],
  "ok" | "warn" | "down"
> = {
  ok: "ok",
  rate_limited: "warn",
  invalid_request: "warn",
  forbidden: "down",
  error: "down",
};

export const USAGE_KEY: Record<ApiKeyUsageEntry["status"], string> = {
  ok: "ok",
  rate_limited: "rate_limited",
  invalid_request: "invalid_request",
  forbidden: "forbidden",
  error: "failed",
};

export const SCOPE_HELP: Readonly<Record<string, string>> = {
  "chat:write": "chat",
  "mcp:list": "mcp_list",
  "mcp:invoke": "mcp_invoke",
  "*": "wildcard",
};

export const TOOL_NAME_PATTERN = /^[a-z][a-z0-9_-]*$/;
export const RATE_MIN = 1;
export const RATE_MAX = 6000;
export const RATE_DEFAULT = 60;
export const MAX_EXPIRY_YEARS = 5;

export function shortKeyId(id: string): string {
  return id.length > 12 ? `${id.slice(0, 9)}…` : id;
}

export function parseTools(raw: string): string[] {
  const names = raw
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
  return [...new Set(names)];
}

export function toDateInput(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function expiryBounds(): { min: string; max: string } {
  const today = new Date();
  const max = new Date(today);
  max.setFullYear(today.getFullYear() + MAX_EXPIRY_YEARS);
  max.setDate(max.getDate() - 1);
  return { min: toDateInput(today), max: toDateInput(max) };
}

/** The end of that day in the viewer's zone. */
export function endOfLocalDay(input: string): number | undefined {
  const [year, month, day] = input.split("-").map(Number);
  if (!year || !month || !day) return undefined;
  return new Date(year, month - 1, day, 23, 59, 59, 999).getTime();
}
