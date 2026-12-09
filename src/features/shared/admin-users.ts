import {
  type AdminUser,
  type AdminUsersListResponse,
  ApiError,
} from "@/lib/core/api";

import { toLogin } from "./to-login";

/** The kernel's own ceiling for `limit` (userStore.list clamps to 500). */
const PAGE_SIZE = 500;

/**
 * Only a kernel that never answers a short page can reach this; 100 pages are
 * 50 000 accounts. Reaching it is an error, not a shortened list: a list cut
 * off in silence is what #67 is about.
 */
const MAX_PAGES = 100;

function toLoginAndThrow(path: string, status: number, body: string): never {
  toLogin(status);
  throw new ApiError(status, `GET ${path} failed: ${status}`, body);
}

/** Browser-only, like the screens that load it through `useResource`. */
async function listPage(offset: number): Promise<AdminUser[]> {
  const path = `/v1/admin/users?limit=${PAGE_SIZE}&offset=${offset}`;
  const res = await fetch(`/bot-api${path}`, {
    headers: { accept: "application/json" },
    cache: "no-store",
    credentials: "include",
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    toLoginAndThrow(path, res.status, body);
  }
  const payload = (await res.json()) as AdminUsersListResponse;
  return payload.users ?? [];
}

/**
 * #67 — `GET /admin/users` answers 100 accounts, oldest first, and no total.
 * Without paging the screens hid every newer account and counted only the ones
 * they had. This walks the pages, so the list is the whole installation.
 *
 * Pages are deduplicated by id: the kernel orders by `created_at`, so an
 * account added between two requests would otherwise appear twice.
 */
export async function listAllAdminUsers(): Promise<AdminUser[]> {
  const users: AdminUser[] = [];
  const seen = new Set<string>();
  for (let page = 0; page < MAX_PAGES; page++) {
    const batch = await listPage(page * PAGE_SIZE);
    for (const user of batch) {
      if (seen.has(user.id)) continue;
      seen.add(user.id);
      users.push(user);
    }
    if (batch.length < PAGE_SIZE) return users;
  }
  throw new Error(`admin users list: no last page after ${MAX_PAGES} requests`);
}
