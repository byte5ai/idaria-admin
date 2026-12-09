/**
 * #67 — GET /admin/users answers 100 accounts by default and no total, so the
 * list has to be paged: every account, oldest first, duplicates from a
 * concurrent insert dropped, and a kernel that never ends the walk an error.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/core/api";

import { listAllAdminUsers } from "./admin-users";

const json = (payload: unknown, status = 200) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });

/** The kernel side: `limit` is clamped to 500, the order is created_at ASC. */
function installKernel(count: number) {
  const requests: { limit: number; offset: number }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const query = new URL(input, "http://localhost").searchParams;
      const limit = Math.min(Number(query.get("limit") ?? 100), 500);
      const offset = Number(query.get("offset") ?? 0);
      requests.push({ limit, offset });
      const users = Array.from(
        { length: Math.max(0, Math.min(limit, count - offset)) },
        (_, index) => ({ id: `u-${offset + index}` }),
      );
      return json({ users });
    }),
  );
  return requests;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("listAllAdminUsers", () => {
  it("asks for 500 at a time and stops on the short page", async () => {
    const requests = installKernel(108);
    const users = await listAllAdminUsers();
    expect(users).toHaveLength(108);
    expect(requests).toEqual([{ limit: 500, offset: 0 }]);
  });

  it("walks the pages past the 100 the kernel answers by default", async () => {
    const requests = installKernel(1201);
    const users = await listAllAdminUsers();
    expect(users).toHaveLength(1201);
    expect(users[0]?.id).toBe("u-0");
    expect(users.at(-1)?.id).toBe("u-1200");
    expect(requests.map((r) => r.offset)).toEqual([0, 500, 1000]);
  });

  it("asks once more when the last page is exactly full", async () => {
    const requests = installKernel(1000);
    const users = await listAllAdminUsers();
    expect(users).toHaveLength(1000);
    expect(requests.map((r) => r.offset)).toEqual([0, 500, 1000]);
  });

  it("keeps an account once when a page repeats it", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string) => {
        const offset = Number(
          new URL(input, "http://localhost").searchParams.get("offset"),
        );
        // An insert between the two requests shifts the window by one.
        const first = offset === 0 ? 0 : 499;
        const users = Array.from(
          { length: offset === 0 ? 500 : 2 },
          (_, i) => ({
            id: `u-${first + i}`,
          }),
        );
        return json({ users });
      }),
    );
    const users = await listAllAdminUsers();
    expect(users).toHaveLength(501);
    expect(new Set(users.map((user) => user.id)).size).toBe(501);
  });

  it("fails instead of looping when no page is ever short", async () => {
    const requests = installKernel(Number.MAX_SAFE_INTEGER);
    await expect(listAllAdminUsers()).rejects.toThrow(/no last page/);
    expect(requests).toHaveLength(100);
  });

  it("passes a refusal on as an ApiError", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ code: "forbidden" }, 403)),
    );
    await expect(listAllAdminUsers()).rejects.toBeInstanceOf(ApiError);
  });
});
